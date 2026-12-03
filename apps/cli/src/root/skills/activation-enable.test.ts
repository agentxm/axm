/**
 * Handler evidence for `axm skills enable`: enabling a configured skill whose
 * accepted content is absent is refused and leaves its settings disabled.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach } from "vitest";
import { extensionName, writeWorkspaceFiles } from "../../test-support/test-stubs.js";
import { makeWorkspaceLifecycleTestContext } from "../../test-support/test-helpers.js";
import { handleEnable } from "../activation-handler.js";

describe("enable.handler", () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "enable-handler-test-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("refuses to enable a configured-disabled skill without trusted content", () => {
    const { provide, logs, rendererState } = makeWorkspaceLifecycleTestContext();
    // Skill in settings as disabled but not in lockfile
    writeWorkspaceFiles(path.join(tempDir, ".axm"), {
      agents: ["claude-code"],
      skills: { "my-skill": { source: "@acme/skills/my-skill", enabled: false } },
      lockfileSkills: {},
    });

    return provide(
      Effect.gen(function* () {
        yield* handleEnable("skill", { name: extensionName("my-skill"), preview: false });

        expect(logs.success).toEqual([]);
        expect(rendererState.docs.flatMap((entry) => entry.doc)).toContainEqual(
          expect.objectContaining({
            _tag: "ledger",
            rows: expect.arrayContaining([
              expect.objectContaining({ id: "my-skill", mark: "failed" }),
            ]),
          }),
        );

        // The refusal leaves the skill disabled.
        const settings = JSON.parse(fs.readFileSync(path.join(tempDir, "axm.json"), "utf-8"));
        expect(settings.skills?.["my-skill"]).toEqual({
          source: "@acme/skills/my-skill",
          enabled: false,
        });
        expect(fs.existsSync(path.join(tempDir, ".claude", "skills", "my-skill"))).toBe(false);
      }),
    );
  });
});
