import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";

import {
  authoringWorkspaceEnvironment,
  makeAuthoringWorkspace,
  previewExecution,
  type AuthoringWorkspace,
} from "../../test-support/authoring-workspace.js";
import { ImportNativeExtension } from "../import-native-extension.js";

const SUBAGENT = "reviewer";
const NATIVE_DOCUMENT = `---\nname: native-${SUBAGENT}\ndescription: Review assigned work\nmodel: fast\n---\n\nReview carefully.\n`;

describe("Subagent import preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A project workspace authored by `@acme` holding one native Claude Code subagent. */
  const workspaceWithNativeSubagent = () => {
    const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
    cleanups.push(created.cleanup);
    created.write(`.claude/agents/${SUBAGENT}.md`, NATIVE_DOCUMENT);
    return {
      created,
      nativeFile: nodePath.join(created.root, ".claude", "agents", `${SUBAGENT}.md`),
      before: created.snapshot(),
    };
  };

  const previewImport = (created: AuthoringWorkspace, source: string, target: string) => {
    const environment = authoringWorkspaceEnvironment(created);
    return {
      environment,
      run: Effect.gen(function* () {
        const candidate = yield* ImportNativeExtension.prepare({
          type: "subagent",
          source,
          target,
          enable: false,
        });
        return yield* ImportNativeExtension.previewOrApply(candidate, previewExecution);
      }).pipe(Effect.scoped, Effect.provide(environment.layer)),
    };
  };

  it.effect("a previewed import of a native subagent changes no protected state", () =>
    Effect.gen(function* () {
      const { created, nativeFile, before } = workspaceWithNativeSubagent();
      const { environment, run } = previewImport(
        created,
        nativeFile,
        `@acme/subagents/${SUBAGENT}`,
      );

      const resolution = yield* run;

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({
          label: expect.stringContaining(`@acme/subagents/${SUBAGENT}`),
          state: "ready",
        }),
      ]);
      expect(created.snapshot()).toEqual(before);
      expect(created.exists(`subagents/${SUBAGENT}`)).toBe(false);
      expect(created.read(`.claude/agents/${SUBAGENT}.md`)).toBe(NATIVE_DOCUMENT);
      expect(JSON.stringify(created.settings())).not.toContain(SUBAGENT);
      expect(environment.interaction.confirmApplyChangesCalls).toEqual([]);
    }),
  );

  it.effect("a previewed import onto a target of another type is refused and changes nothing", () =>
    Effect.gen(function* () {
      const { created, nativeFile, before } = workspaceWithNativeSubagent();
      const { environment, run } = previewImport(created, nativeFile, `@acme/skills/${SUBAGENT}`);

      const failure = yield* run.pipe(Effect.flip);

      expect(failure).toMatchObject({
        _tag: "OperationRefused",
        diagnostic: { kind: "authoring-failed" },
        category: "validation",
        detail: `Expected a subagents target FQN, got @acme/skills/${SUBAGENT}`,
      });
      expect(created.snapshot()).toEqual(before);
      expect(environment.interaction.confirmApplyChangesCalls).toEqual([]);
    }),
  );
});
