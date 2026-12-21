import * as fs from "node:fs";
import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { InstructionMaintenanceFailed } from "@agentxm/workspace-kernel/projection";
import { LOCKFILE_VERSION } from "@agentxm/workspace-kernel/workspace-state";

import { fixProject, lintServices } from "../test-helpers.js";
import { makeOfficialAxmSkillWorkspace } from "../testing.js";

/** A workspace that manages its instruction files, with the source present. */
const managedInstructions = {
  instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: false },
} as const;

describe("Lint determined repairs", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("restores a missing instruction alias and leaves authoritative state unchanged", () => {
    const workspace = makeOfficialAxmSkillWorkspace("official-compatible", {
      settings: managedInstructions,
      files: { "AGENTS.md": "# Workspace\n" },
    });
    cleanups.push(workspace.cleanup);
    expect(workspace.exists("CLAUDE.md")).toBe(false);
    const settingsBefore = workspace.readFile("axm.json");
    const sourceBefore = workspace.readFile("AGENTS.md");

    return Effect.gen(function* () {
      const result = yield* fixProject(workspace);

      expect(workspace.readFile("axm.json")).toBe(settingsBefore);
      expect(workspace.readFile("AGENTS.md")).toBe(sourceBefore);
      const alias = nodePath.join(workspace.root, "CLAUDE.md");
      expect(fs.lstatSync(alias).isSymbolicLink()).toBe(true);
      expect(fs.readlinkSync(alias)).toBe("AGENTS.md");

      expect(result.outcome).toBe("success");
      expect(result.document.findings).toEqual([]);
      expect(result.document.summary.exitCategory).toBe("clean");
    }).pipe(Effect.provide(lintServices(workspace)));
  });

  it.effect(
    "does not replace an unowned instruction target whose desired content is ambiguous",
    () => {
      const privateNotes = "# Private Claude notes\n\nIrreplaceable.\n";
      const workspace = makeOfficialAxmSkillWorkspace("official-compatible", {
        settings: managedInstructions,
        files: { "AGENTS.md": "# Workspace\n", "CLAUDE.md": privateNotes },
      });
      cleanups.push(workspace.cleanup);
      const treeBefore = workspace.snapshot();

      return Effect.gen(function* () {
        const failure = yield* Effect.flip(fixProject(workspace));

        expect(failure).toBeInstanceOf(InstructionMaintenanceFailed);
        if (!(failure instanceof InstructionMaintenanceFailed)) return;
        expect(failure.category).toBe("conflict");
        expect(failure.detail).toContain("CLAUDE.md");
        expect(failure.detail).toMatch(/no record of writing|unknown ownership/i);

        expect(fs.lstatSync(nodePath.join(workspace.root, "CLAUDE.md")).isSymbolicLink()).toBe(
          false,
        );
        expect(workspace.readFile("CLAUDE.md")).toBe(privateNotes);
        expect(workspace.snapshot()).toEqual(treeBefore);
      }).pipe(Effect.provide(lintServices(workspace)));
    },
  );

  it.effect("records the repaired ignore region's projection row with the repair", () => {
    const workspace = makeOfficialAxmSkillWorkspace("official-compatible", {
      settings: { instructionFiles: { fileName: "AGENTS.md", gitignoreAliases: true } },
      files: { "AGENTS.md": "# Workspace\n", ".git/HEAD": "ref: refs/heads/main\n" },
    });
    cleanups.push(workspace.cleanup);

    return Effect.gen(function* () {
      yield* fixProject(workspace);

      expect(workspace.readFile(".gitignore")).toContain("# axm:instruction-aliases");
      const lockfile = workspace.readFile("axm.lock");
      expect(lockfile).toContain("[projections.");
      expect(lockfile).toContain(".gitignore");
    }).pipe(Effect.provide(lintServices(workspace)));
  });

  it.effect("refuses a newer lockfile before writing any alias", () => {
    const workspace = makeOfficialAxmSkillWorkspace("official-compatible", {
      settings: managedInstructions,
      files: { "AGENTS.md": "# Workspace\n" },
    });
    cleanups.push(workspace.cleanup);
    workspace.writeFile("axm.lock", `version = ${LOCKFILE_VERSION + 1}\n`);
    const treeBefore = workspace.snapshot();

    return Effect.gen(function* () {
      yield* Effect.flip(fixProject(workspace));

      expect(workspace.exists("CLAUDE.md")).toBe(false);
      expect(workspace.snapshot()).toEqual(treeBefore);
    }).pipe(Effect.provide(lintServices(workspace)));
  });
});
