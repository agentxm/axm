/**
 * Handler evidence for `axm skills disable`: disabling a declared skill keeps
 * the source its settings entry declares and moves only its activation.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach } from "vitest";
import { writeWorkspaceFiles } from "../../test-support/test-stubs.js";
import { makeWorkspaceLifecycleTestContext } from "../../test-support/test-helpers.js";
import { handleDisable } from "../activation-handler.js";

describe("disable.handler", () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "disable-handler-test-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("does not offer an undo for a preview", () => {
    const { provide, rendererState } = makeWorkspaceLifecycleTestContext({ machine: true });
    writeWorkspaceFiles(path.join(tempDir, ".axm"), {
      agents: ["claude-code"],
      skills: { "my-skill": "@acme/skills/my-skill" },
      lockfileSkills: {},
    });
    return provide(
      Effect.gen(function* () {
        yield* handleDisable("skill", { name: "my-skill", preview: true });
        expect(rendererState.results[0]).toMatchObject({ outcome: "previewed" });
        expect(JSON.stringify(rendererState.results[0])).not.toContain("Undo");
      }),
    );
  });

  it.effect("disables a configured skill with no lockfile entry", () => {
    const { provide, rendererState } = makeWorkspaceLifecycleTestContext();
    // Skill in settings as enabled (string form) but not in lockfile
    writeWorkspaceFiles(path.join(tempDir, ".axm"), {
      agents: ["claude-code"],
      skills: { "my-skill": "@acme/skills/my-skill" },
      lockfileSkills: {},
    });

    return provide(
      Effect.gen(function* () {
        yield* handleDisable("skill", { name: "my-skill", preview: false });

        expect(rendererState.docs.map((entry) => entry.doc).join("")).toMatch(/disabled/iu);

        // The declared source survives; only the activation moves.
        const settings = JSON.parse(fs.readFileSync(path.join(tempDir, "axm.json"), "utf-8"));
        expect(settings.skills?.["my-skill"]).toEqual({
          source: "@acme/skills/my-skill",
          enabled: false,
        });
      }),
    );
  });
});
