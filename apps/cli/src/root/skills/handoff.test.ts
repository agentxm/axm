/**
 * Handler-level evidence for `axm skills handoff`: an explicit `--agent`
 * selection that differs from an existing workspace's configured agents is
 * refused before any transfer is prepared.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach } from "vitest";

import { getAppError, makeWorkspaceLifecycleTestContext } from "../../test-support/test-helpers.js";
import { writeWorkspaceFiles } from "../../test-support/test-stubs.js";
import { handleHandoff } from "./handoff.js";

const body = "---\nname: review\n---\n# Review\n";

/** A verified Skills-manager installation of `review` from a local source. */
const writeManagedInstallation = (root: string): void => {
  const source = path.join(root, "upstream", "review");
  const canonical = path.join(root, ".agents", "skills", "review");
  fs.mkdirSync(source, { recursive: true });
  fs.mkdirSync(canonical, { recursive: true });
  fs.writeFileSync(path.join(source, "SKILL.md"), body);
  fs.writeFileSync(path.join(canonical, "SKILL.md"), body);
  fs.writeFileSync(
    path.join(root, "skills-lock.json"),
    JSON.stringify({
      version: 1,
      skills: {
        review: {
          source,
          sourceType: "local",
          computedHash: createHash("sha256").update("SKILL.md").update(body).digest("hex"),
        },
      },
    }),
  );
};

describe("skills handoff handler", () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "skills-handoff-test-")));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("with a different --agent set refuses before preparation", () => {
    const { provide, rendererState } = makeWorkspaceLifecycleTestContext({ machine: true });
    writeWorkspaceFiles(path.join(tempDir, ".axm"), { agents: ["claude-code"] });
    writeManagedInstallation(tempDir);
    return provide(
      Effect.gen(function* () {
        const failure = yield* handleHandoff({
          skills: ["review"],
          all: false,
          workspaceAgents: ["codex"],
          preview: true,
        }).pipe(Effect.flip);
        expect(getAppError(failure).code).toBe("usage");
        expect(rendererState.results).toEqual([]);
      }),
    );
  });
});
