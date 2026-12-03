/**
 * The archive walk refuses a linked ignore input it observed while listing the
 * package, before any archive refusal it would otherwise reach.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { prepareZipArchive } from "./archive.js";
import { expectPublishRefused } from "./test-helpers.js";

const withRoot = <A, E, R>(body: (root: string) => Effect.Effect<A, E, R>) =>
  Effect.acquireUseRelease(
    Effect.sync(() => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-archive-walk-")))),
    body,
    (root) => Effect.sync(() => fs.rmSync(root, { recursive: true, force: true })),
  );

describe("archive walk", () => {
  it.effect("refuses a linked ignore input before any archive refusal", () =>
    withRoot((root) =>
      Effect.gen(function* () {
        // A skill package outside any Git repository, so its ignore boundary is the package root.
        fs.writeFileSync(path.join(root, "skill.json"), '{"name":"review"}\n');
        fs.writeFileSync(path.join(root, "SKILL.md"), "# Review\n");
        fs.writeFileSync(path.join(root, "secret.txt"), "secret");
        fs.symlinkSync("secret.txt", path.join(root, ".gitignore"));
        // An archive refusal the walk would otherwise reach.
        fs.symlinkSync("SKILL.md", path.join(root, "linked.json"));

        const failure = yield* prepareZipArchive(root, { manifest: "linked.json" }).pipe(
          Effect.flip,
        );

        expect(expectPublishRefused(failure).detail).toBe(
          "A publication .gitignore must be a regular file, not a symbolic link.",
        );
      }),
    ).pipe(Effect.provide(NodeServices.layer)),
  );
});
