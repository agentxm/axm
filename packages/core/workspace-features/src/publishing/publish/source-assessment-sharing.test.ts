/**
 * What a publish preparation concludes of Git while it assesses a package's
 * source state.
 *
 * The assessment hashes the payload the archive already read rather than
 * reading it again; whatever it shares, it must reach the same conclusion as
 * an assessment that reads every payload entry itself.
 */

import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import {
  GitDirectoryComparison,
  type GitDirectoryComparisonService,
} from "@agentxm/workspace-kernel/sources";
import { GitDirectoryComparisonLive } from "@agentxm/workspace-kernel/sources/live";
import { withoutLocalGitEnvironment } from "@agentxm/host-primitives";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { makePublishWorld, requestFor, type PublishWorld } from "../test-helpers.js";
import { assessPublishSourceState } from "../source-state.js";
import { PublishExtensions } from "../index.js";

const git = (cwd: string, ...args: ReadonlyArray<string>) =>
  execFileSync("git", args, { cwd, env: withoutLocalGitEnvironment(process.env), stdio: "pipe" });

const commitAll = (cwd: string) => {
  git(cwd, "add", ".");
  git(cwd, "-c", "user.name=Test", "-c", "user.email=test@example.test", "commit", "-qm", "init");
};

describe("Publish source assessment payload reads", () => {
  const worlds: Array<PublishWorld> = [];
  afterEach(() => {
    for (const world of worlds.splice(0)) world.cleanup();
  });

  it.effect("the shared payload assessment matches a fresh one and reports every edit", () =>
    Effect.gen(function* () {
      let current: GitDirectoryComparisonService["compare"] | undefined;
      const compare: GitDirectoryComparisonService["compare"] = (input) =>
        current === undefined ? Effect.die("No live comparison yet") : current(input);
      const world = makePublishWorld({ settings: { skills: { notes: "workspace" } }, compare });
      worlds.push(world);
      // An included file, an included link to it, an excluded draft, and an empty directory.
      const dir = world.write("skill", { name: "notes", publishExclude: ["drafts/**"] });
      fs.writeFileSync(nodePath.join(dir, "notes.md"), "committed notes\n");
      fs.symlinkSync("notes.md", nodePath.join(dir, "alias.md"));
      fs.mkdirSync(nodePath.join(dir, "drafts"));
      fs.writeFileSync(nodePath.join(dir, "drafts", "old.md"), "draft\n");
      fs.mkdirSync(nodePath.join(dir, "empty"));
      git(world.root, "init", "-q");
      commitAll(world.root);
      // Edit every kind of payload entry after the commit, the draft included.
      fs.writeFileSync(nodePath.join(dir, "notes.md"), "edited notes\n");
      fs.rmSync(nodePath.join(dir, "alias.md"));
      fs.symlinkSync("./notes.md", nodePath.join(dir, "alias.md"));
      fs.chmodSync(nodePath.join(dir, "src", "SKILL.md"), 0o755);
      fs.writeFileSync(nodePath.join(dir, "drafts", "old.md"), "edited draft\n");

      const { assessment, live } = yield* world.provide(
        Effect.gen(function* () {
          current = (yield* GitDirectoryComparison.pipe(Effect.provide(GitDirectoryComparisonLive)))
            .compare;
          const prepared = yield* PublishExtensions.prepare(
            requestFor(world, { preview: true, acceptWarnings: true }),
          );
          if (prepared._tag !== "Ready") return yield* Effect.die("Expected a ready preparation");
          const candidate = prepared.candidate.uploadCandidates[0];
          if (candidate === undefined) return yield* Effect.die("Expected one upload candidate");
          // An assessment that reads every payload entry itself, for reference.
          const live = yield* assessPublishSourceState({
            directory: candidate.extensionDir,
            archivePlan: candidate.archivePlan,
            selection: candidate.fileSelection,
          });
          return { assessment: candidate.sourceAssessment, live };
        }),
      );

      expect(assessment).toEqual(live);
      expect(assessment?.state).toMatchObject({
        status: "differs-from-head",
        differences: [
          { path: "alias.md", change: "modified" },
          // Git cannot hold an empty directory.
          { path: "empty/", change: "added" },
          { path: "notes.md", change: "modified" },
          { path: "src/SKILL.md", change: "modified" },
        ],
      });
    }),
  );
});
