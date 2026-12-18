import { join } from "node:path";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { validateCliReadme } from "./release-packages.js";
import { captureReleaseCommand, runReleaseCommand } from "./release-process.js";

export const specification = defineSpecification({
  requirement: "system/distribution/cli-readme-matches-source",
  title: "The npm package ships the repository README for its source revision",
  statement:
    "Every stable and preview axm.sh tarball shall contain exactly one regular package/README.md file byte-for-byte identical to the root README.md of its source commit.",
  class: "process",
  role: "supporting",
  goals: ["trustworthy-distribution"],
  boundary: "packed-artifact",
  boundaryRationale:
    "The release validator checks real tarballs against an isolated Git history. The artifact gate checks the assembled package without publishing it.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

it.effect(
  "distinguishes the source commit from a publisher checkout differing by one newline",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-readme-source-" });
      const git = (...args: string[]) =>
        captureReleaseCommand("git", args, {
          cwd: root,
          env: { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" },
          extendEnv: true,
        });
      yield* git("init", "--quiet");
      const commitReadme = Effect.fnUntraced(function* (text: string) {
        yield* fs.writeFileString(join(root, "README.md"), text);
        yield* git("add", "README.md");
        yield* git(
          "-c",
          "user.name=Fixture",
          "-c",
          "user.email=test@example.invalid",
          "commit",
          "-qm",
          "Update README",
        );
        return yield* git("rev-parse", "HEAD");
      });
      const source = "# AXM\n";
      const checkout = source.trimEnd();
      const commit = yield* commitReadme(source);
      yield* commitReadme(checkout);

      const tarball = join(root, "axm.sh.tgz");
      const readme = join(root, "package", "README.md");
      yield* fs.makeDirectory(join(root, "package"));
      const pack = () => runReleaseCommand("tar", ["-czf", tarball, "-C", root, "package"]);
      yield* fs.writeFileString(readme, source);
      yield* pack();
      yield* validateCliReadme(tarball, root, commit);

      yield* fs.writeFileString(readme, checkout);
      yield* pack();
      yield* validateCliReadme(tarball, root, undefined);
      const mismatch = yield* Effect.flip(validateCliReadme(tarball, root, commit));
      expect(mismatch.message).toContain(`differs from the root README.md at ${commit}`);
    }).pipe(Effect.provide(NodeServices.layer)),
);
