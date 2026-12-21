import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";

import { archiveContents, prepareZipArchive } from "../test-helpers.js";

describe("Publication file selection", () => {
  for (const row of [
    {
      name: "default Git selection",
      include: undefined,
      exclude: [],
      retained: [".hidden", "src/SKILL.md", "src/keep.log"],
      omitted: ["dist/build.js", "config.json", "src/other.log"],
    },
    {
      name: "explicit generated content",
      include: ["/src/", "/dist/"],
      exclude: ["*.log"],
      retained: ["src/SKILL.md", "dist/build.js"],
      omitted: [".hidden", "config.json", "src/keep.log", "src/other.log"],
    },
    {
      name: "empty allowlist",
      include: [],
      exclude: [],
      retained: [],
      omitted: [
        ".hidden",
        "src/SKILL.md",
        "dist/build.js",
        "config.json",
        "src/keep.log",
        "src/other.log",
      ],
    },
    {
      name: "ordered exceptions",
      include: ["**", "!*.log"],
      exclude: ["**/*.json", "!config.json", "!skill.json"],
      retained: [".hidden", "src/SKILL.md", "dist/build.js", "config.json"],
      omitted: ["src/keep.log", "src/other.log"],
    },
  ]) {
    it.effect(row.name, () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const packageRoot = path.join(root, "skills", "review");
        yield* fs.makeDirectory(path.join(root, ".git"));
        yield* fs.makeDirectory(path.join(packageRoot, "src"), { recursive: true });
        yield* fs.makeDirectory(path.join(packageRoot, "dist"));
        yield* fs.writeFileString(path.join(root, ".gitignore"), "*.log\n");
        yield* fs.writeFileString(path.join(root, "skills", ".gitignore"), "dist/\n**/*.json\n");
        yield* fs.writeFileString(path.join(packageRoot, "src", ".gitignore"), "!keep.log\n");
        for (const file of [
          ".hidden",
          "skill.json",
          "src/SKILL.md",
          "dist/build.js",
          "config.json",
          "src/keep.log",
          "src/other.log",
        ])
          yield* fs.writeFileString(
            path.join(packageRoot, file),
            file === "skill.json" ? "{}" : "package content",
          );
        yield* fs.writeFileString(
          path.join(packageRoot, "src", ".git"),
          "gitdir: ../administration",
        );
        const planned = yield* prepareZipArchive(packageRoot, {
          ...(row.include === undefined ? {} : { include: row.include }),
          exclude: row.exclude,
          manifest: "skill.json",
        });
        const contents = yield* archiveContents(planned.archive.copyBytes());
        expect(contents["skill.json"]).toBeDefined();
        expect(contents["src/.git"]).toBeUndefined();
        for (const file of row.retained) expect(contents[file], file).toBeDefined();
        for (const file of row.omitted) expect(contents[file], file).toBeUndefined();
      }).pipe(Effect.provide(NodeServices.layer)),
    );
  }

  it.effect("refuses explicit manifest removal but accepts a final restoring exception", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(path.join(root, "skill.json"), "{}");
      const refused = yield* prepareZipArchive(root, { exclude: ["**/*.json"] }).pipe(
        Effect.result,
      );
      expect(refused._tag).toBe("Failure");
      const restored = yield* prepareZipArchive(root, { exclude: ["**/*.json", "!skill.json"] });
      expect(restored.plan.included.map(({ path }) => path)).toEqual(["skill.json"]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
