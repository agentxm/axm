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

const SKILL = "native-review";
const NATIVE_DOCUMENT = `---\nname: ${SKILL}\ndescription: Review code\n---\n\nNative instructions.\n`;

describe("Skill import preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** A project workspace authored by `@acme` holding one native Claude Code skill. */
  const workspaceWithNativeSkill = () => {
    const created = makeAuthoringWorkspace({ owner: "@acme", agents: ["claude-code"] });
    cleanups.push(created.cleanup);
    created.write(`.claude/skills/${SKILL}/SKILL.md`, NATIVE_DOCUMENT);
    return {
      created,
      nativeDir: nodePath.join(created.root, ".claude", "skills", SKILL),
      before: created.snapshot(),
    };
  };

  const previewImport = (created: AuthoringWorkspace, source: string, target: string) => {
    const environment = authoringWorkspaceEnvironment(created);
    return {
      environment,
      run: Effect.gen(function* () {
        const candidate = yield* ImportNativeExtension.prepare({
          type: "skill",
          source,
          target,
          enable: false,
        });
        return yield* ImportNativeExtension.previewOrApply(candidate, previewExecution);
      }).pipe(Effect.scoped, Effect.provide(environment.layer)),
    };
  };

  it.effect("a previewed import of a native skill changes no protected state", () =>
    Effect.gen(function* () {
      const { created, nativeDir, before } = workspaceWithNativeSkill();
      const { environment, run } = previewImport(created, nativeDir, `@acme/skills/${SKILL}`);

      const resolution = yield* run;

      expect(deriveOperationOutcome(resolution)).toBe("previewed");
      expect(resolution.units).toEqual([
        expect.objectContaining({
          label: expect.stringContaining(`@acme/skills/${SKILL}`),
          state: "ready",
        }),
      ]);
      expect(created.snapshot()).toEqual(before);
      expect(created.exists(`skills/${SKILL}`)).toBe(false);
      expect(created.read(`.claude/skills/${SKILL}/SKILL.md`)).toBe(NATIVE_DOCUMENT);
      expect(JSON.stringify(created.settings())).not.toContain(SKILL);
      expect(environment.interaction.confirmApplyChangesCalls).toEqual([]);
    }),
  );
});
