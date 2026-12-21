import * as nodeFs from "node:fs";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import {
  canonicalMaterializationPaths,
  materializeExternalPackage,
} from "./canonical-directory.js";

describe("Cross-filesystem package publication", () => {
  it.effect.skipIf(process.platform !== "linux" || !nodeFs.existsSync("/dev/shm"))(
    "copies scratch content into same-parent staging before publication",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const source = yield* fs.makeTempDirectoryScoped({
          directory: "/dev/shm",
          prefix: "axm-cross-fs-source-",
        });
        const workspace = yield* fs.makeTempDirectoryScoped({ prefix: "axm-cross-fs-target-" });
        expect((yield* fs.stat(source)).dev).not.toBe((yield* fs.stat(workspace)).dev);
        yield* fs.writeFileString(path.join(source, "SKILL.md"), "# Cross filesystem\n");
        const canonicalPath = path.join(workspace, "agent_extensions", "skill");

        yield* materializeExternalPackage({
          baseDir: workspace,
          canonicalPath,
          sourceLocation: source,
          copyFailureCode: "validation",
          copyFailureDetail: (target) => `Failed to copy source to ${target}`,
        });

        expect(yield* fs.readFileString(path.join(canonicalPath, "SKILL.md"))).toBe(
          "# Cross filesystem\n",
        );
        const siblings = canonicalMaterializationPaths(canonicalPath);
        expect(yield* fs.exists(siblings.stagingPath)).toBe(false);
        expect(yield* fs.exists(siblings.backupPath)).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
