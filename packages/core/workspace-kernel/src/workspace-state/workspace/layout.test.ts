import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Path from "effect/Path";
import * as FileSystem from "effect/FileSystem";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { resolveAuthoredDirectories, resolveProjectWorkspaceLayout } from "../index.js";

const projectRoot = decodeAbsolutePathSync("/tmp/axm-project");

const realTempProject = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  return decodeAbsolutePathSync(yield* fs.realPath(yield* fs.makeTempDirectoryScoped()));
});

describe("WorkspaceLayout", () => {
  it.effect(
    "uses settings keys for authored roots and plural directories for omitted overrides",
    () =>
      Effect.gen(function* () {
        const roots = yield* resolveAuthoredDirectories(yield* Path.Path, projectRoot, {
          mcpServersConfig: { dir: "services" },
          skillsConfig: { dir: "extensions/skills" },
        });
        expect(roots.get("mcp-server")).toBe(path.join(projectRoot, "services"));
        expect(roots.get("skill")).toBe(path.join(projectRoot, "extensions", "skills"));
        expect(roots.get("pack")).toBe(path.join(projectRoot, "packs"));
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "rejects symbolic-link roots and direct packages, including dangling package links",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = decodeAbsolutePathSync(yield* fs.makeTempDirectoryScoped());
        const skills = path.join(root, "skills");
        yield* fs.makeDirectory(path.join(root, "target"));
        yield* fs.symlink("target", skills);
        const rootFailure = yield* resolveProjectWorkspaceLayout(root, {}).pipe(Effect.flip);
        expect(rootFailure.detail).toContain("authored roots cannot be symlinks");
        yield* fs.remove(skills);
        yield* fs.makeDirectory(skills);
        yield* fs.symlink("absent", path.join(skills, "linked"));
        const packageFailure = yield* resolveProjectWorkspaceLayout(root, {}).pipe(Effect.flip);
        expect(packageFailure.detail).toContain("direct package directories cannot be symlinks");
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("rejects runtime-state and nested overlapping authored roots", () =>
    Effect.gen(function* () {
      const cases = [
        { skillsConfig: { dir: ".axm/skills" } },
        { skillsConfig: { dir: "extensions" }, rulesConfig: { dir: "extensions/rules" } },
      ];

      for (const settings of cases) {
        const result = yield* Effect.result(resolveProjectWorkspaceLayout(projectRoot, settings));
        expect(Result.isFailure(result)).toBe(true);
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("refuses a later authored root whose real path leaves the project", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* realTempProject;
      const outside = yield* realTempProject;
      yield* fs.makeDirectory(path.join(root, "skills"));
      yield* fs.makeDirectory(path.join(outside, "mcps"));
      yield* fs.symlink(outside, path.join(root, "outer"));
      const mcps = path.join(root, "outer", "mcps");

      const failure = yield* resolveProjectWorkspaceLayout(root, {
        mcpServersConfig: { dir: "outer/mcps" },
      }).pipe(Effect.flip);
      expect(failure.detail).toContain(`authored root ${mcps}: real path escapes the workspace`);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
