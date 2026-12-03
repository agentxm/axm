import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { HandoffSkills } from "./index.js";
import { makeLifecycleFixture } from "./testing.js";

const body = "---\nname: review\ncustom: untouched\n---\n# Review\n";
const notes = "Reference notes\n";

/** The manager's published hash: sorted relative paths, each followed by its bytes. */
const managerHash = (files: Readonly<Record<string, string>>) => {
  const hash = createHash("sha256");
  for (const name of Object.keys(files).sort((left, right) => left.localeCompare(right))) {
    hash.update(name);
    hash.update(files[name] ?? "");
  }
  return hash.digest("hex");
};

const writeSkill = (directory: string, files: Readonly<Record<string, string>>) => {
  fs.mkdirSync(directory, { recursive: true });
  for (const [name, content] of Object.entries(files))
    fs.writeFileSync(path.join(directory, name), content);
};

describe("Skills handoff preparation", () => {
  it.effect("fails with the walk's refusal when the installed copy holds an escaping link", () =>
    Effect.gen(function* () {
      const workspace = yield* Effect.acquireRelease(
        Effect.sync(() =>
          makeLifecycleFixture({ sources: "live", settings: { agents: ["claude-code"] } }),
        ),
        (workspace) => Effect.sync(() => workspace.cleanup()),
      );
      const sourceFiles = { "SKILL.md": body, "notes.md": notes };
      const source = path.join(workspace.root, "upstream", "review");
      const canonical = path.join(workspace.root, ".agents", "skills", "review");
      const alias = path.join(workspace.root, ".claude", "skills", "review");
      writeSkill(source, sourceFiles);
      writeSkill(canonical, sourceFiles);
      // A link escaping the canonical copy, which the materialized-tree walk refuses.
      fs.symlinkSync(path.join("..", "..", "..", "upstream"), path.join(canonical, "escape"));
      fs.mkdirSync(path.dirname(alias), { recursive: true });
      fs.symlinkSync(path.relative(path.dirname(alias), canonical), alias);
      const lockPath = path.join(workspace.root, "skills-lock.json");
      fs.writeFileSync(
        lockPath,
        JSON.stringify({
          version: 1,
          skills: {
            review: { source, sourceType: "local", computedHash: managerHash(sourceFiles) },
          },
        }),
      );

      const outcome = yield* workspace
        .provide(HandoffSkills.prepare({ lockPath, skills: ["review"], all: false }))
        .pipe(Effect.result);

      expect(outcome._tag).toBe("Failure");
      if (outcome._tag !== "Failure") return;
      expect(outcome.failure).toMatchObject({
        _tag: "MaterializedTreeInvalid",
        root: fs.realpathSync(canonical),
        reason: "unsafe symlink: escape",
      });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
