import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { NativeWriteAuthority, NativeWriteRefused } from "@agentxm/workspace-kernel/agent-adapters";

import {
  applyExecution,
  authoringWorkspaceLayer,
  makeAuthoringWorkspace,
} from "../test-support/authoring-workspace.js";
import { ImportNativeExtension } from "./import-native-extension.js";
import { nativeMcpDiscovery, writeNativeRemoteMcp } from "../test-support/native-mcp.js";

describe("ImportNativeExtension", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "refuses the sealed import when another writer changes the selected native MCP connection",
    () =>
      Effect.gen(function* () {
        const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
        cleanups.push(created.cleanup);
        writeNativeRemoteMcp(created);
        yield* Effect.gen(function* () {
          const candidate = yield* ImportNativeExtension.prepare({
            type: "mcp-server",
            target: "@acme/mcps/context",
            enable: false,
            nonInteractive: true,
            discovery: nativeMcpDiscovery(created),
          });
          const before = created.read(".mcp.json");
          expect(before).toContain("review-team");
          created.write(".mcp.json", String(before).replace("review-team", "edited-team"));
          const afterEdit = created.snapshot();
          const result = yield* ImportNativeExtension.previewOrApply(candidate, applyExecution);
          expect(result.blocking?.class).toBe("stale-candidate");
          expect(created.snapshot()).toEqual(afterEdit);
        }).pipe(Effect.scoped, Effect.provide(authoringWorkspaceLayer(created)));
      }),
  );

  it.effect(
    "restores an authored MCP package and its new parent after a late native write failure",
    () =>
      Effect.gen(function* () {
        const created = makeAuthoringWorkspace({
          owner: "@acme",
          agents: ["claude-code", "cursor"],
        });
        cleanups.push(created.cleanup);
        writeNativeRemoteMcp(created);
        const discovery = nativeMcpDiscovery(created);
        const before = created.snapshot();
        const injected = yield* Ref.make(false);
        const resolution = yield* Effect.gen(function* () {
          const candidate = yield* ImportNativeExtension.prepare({
            type: "mcp-server",
            target: "@acme/mcps/context",
            enable: true,
            nonInteractive: true,
            discovery,
          });
          const authority = yield* NativeWriteAuthority;
          return yield* ImportNativeExtension.previewOrApply(candidate, applyExecution).pipe(
            Effect.provideService(NativeWriteAuthority, {
              ...authority,
              protect: (target) =>
                target === nodePath.join(created.root, ".cursor/mcp.json")
                  ? Effect.gen(function* () {
                      expect(created.exists("mcps/context/mcp.json")).toBe(true);
                      yield* Ref.set(injected, true);
                      return yield* new NativeWriteRefused({
                        path: target,
                        cause: "injected-native-write-failure",
                      });
                    })
                  : authority.protect(target),
            }),
          );
        }).pipe(Effect.scoped, Effect.provide(authoringWorkspaceLayer(created)));
        expect(yield* Ref.get(injected)).toBe(true);
        expect(deriveOperationOutcome(resolution)).toBe("failed");
        expect(created.snapshot()).toEqual(before);
      }),
  );

  it.effect("refuses a skill import into an occupied target while preparing", () =>
    Effect.gen(function* () {
      const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
      cleanups.push(created.cleanup);
      created.write(
        ".claude/skills/native-review/SKILL.md",
        "---\nname: native-review\ndescription: Review code\n---\n\nNative.\n",
      );
      created.write("skills/native-review/notes.md", "occupied\n");
      const before = created.snapshot();

      const failure = yield* ImportNativeExtension.prepare({
        type: "skill",
        source: nodePath.join(created.root, ".claude/skills/native-review"),
        target: "@acme/skills/native-review",
        enable: false,
      }).pipe(Effect.flip, Effect.scoped, Effect.provide(authoringWorkspaceLayer(created)));

      expect(failure).toMatchObject({ _tag: "CreateDestinationExists" });
      expect(created.snapshot()).toEqual(before);
    }),
  );
});
