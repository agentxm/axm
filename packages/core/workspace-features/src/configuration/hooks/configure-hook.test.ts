import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, describe, expect, it } from "@effect/vitest";

import { applyPlanExecution, deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import { ConfigureHook } from "../index.js";
import { makeConfigurationFixture } from "../testing.js";

const EDITED_SCRIPT = "exit 1\n";

/**
 * Platform services whose filesystem rewrites `script` once, as soon as the
 * armed apply creates its rollback snapshot directory. The transaction creates
 * that directory after candidate freshness has passed and before the
 * transition runs, so the edit reaches only the locked recheck. It stands in
 * for a foreign edit at that point; it cannot establish timing of a real one.
 */
const editsScriptAtRollbackSnapshot = (script: string) => {
  let armed = false;
  let edited = false;
  const layer = Layer.provideMerge(
    Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const base = yield* FileSystem.FileSystem;
        return FileSystem.make({
          ...base,
          makeTempDirectory: (options) =>
            base.makeTempDirectory(options).pipe(
              Effect.tap((directory) =>
                armed && nodePath.basename(directory).startsWith("axm-rollback-")
                  ? Effect.sync(() => {
                      armed = false;
                      fs.writeFileSync(script, EDITED_SCRIPT);
                      edited = true;
                    })
                  : Effect.void,
              ),
            ),
        });
      }),
    ).pipe(Layer.provide(NodeFileSystem.layer)),
    NodeServices.layer,
  );
  return {
    layer,
    arm: Effect.sync(() => {
      armed = true;
    }),
    edited: () => edited,
  };
};

const manifest = JSON.stringify({
  owner: "@acme",
  type: "hook",
  name: "audit",
  version: "1.0.0",
  configuration: { label: { type: "string", default: "original" } },
  bindings: { audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" } },
  implementations: [
    {
      id: "claude",
      protocol: "claude-code",
      bindings: [
        {
          id: "audit",
          event: "PreToolUse",
          handler: {
            type: "command",
            runtime: "bash",
            entrypoint: "src/hook.sh",
            args: [{ config: "label" }],
          },
        },
      ],
    },
  ],
});

const acceptingExecutionChanges = applyPlanExecution({
  approval: "preapproved",
  acceptedPolicies: new Set(["accept-execution-changes"]),
  recovery: { command: ["hooks", "configure"], arguments: [] },
});

describe("Hook configuration locked content recheck", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect(
    "refuses workspace package content edited under the lock through the locked content recheck",
    () => {
      const world = makeConfigurationFixture({
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          hooks: { audit: { source: "workspace", enabled: true } },
        },
        files: { "hooks/audit/hook.json": manifest, "hooks/audit/src/hook.sh": "exit 0\n" },
      });
      cleanups.push(world.cleanup);
      const script = nodePath.join(world.root, "hooks/audit/src/hook.sh");
      const edit = editsScriptAtRollbackSnapshot(script);
      return world
        .provide(
          Effect.gen(function* () {
            const candidate = yield* ConfigureHook.prepare({
              name: "audit",
              configuration: { label: "replacement" },
            });
            const before = world.snapshot();
            yield* edit.arm;
            const resolution = yield* ConfigureHook.previewOrApply(
              candidate,
              acceptingExecutionChanges,
            );
            // A workspace package has no locked tree, so only the locked content
            // hash compare sees the edit; nothing beyond the edit itself is written.
            expect(edit.edited()).toBe(true);
            expect(deriveOperationOutcome(resolution)).toBe("failed");
            expect(resolution.failure).toMatchObject({
              cause: {
                cause: {
                  cause: {
                    detail:
                      "Hook extension content or configuration changed after preview; prepare the change again",
                  },
                },
              },
            });
            const after = world.snapshot();
            const entry = "hooks/audit/src/hook.sh";
            expect(fs.readFileSync(script, "utf8")).toBe(EDITED_SCRIPT);
            expect(after).toEqual({ ...before, [entry]: after[entry] });
          }),
        )
        .pipe(Effect.provide(edit.layer));
    },
    { timeout: 60_000 },
  );
});
