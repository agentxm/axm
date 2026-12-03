import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";

import { resolveNativeReferent } from "../locations/index.js";
import { groupInstallTargetsByDirectory, type InstallableSkillTarget } from "./skill-artifact.js";

describe("skill install target grouping", () => {
  it.effect("resolves every spelling again in a later grouping and sees a retarget", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs
        .makeTempDirectoryScoped({ prefix: "axm-skill-grouping-" })
        .pipe(Effect.flatMap(resolveNativeReferent));
      const shared = path.join(root, ".agents/skills");
      const claude = path.join(root, ".claude/skills");
      yield* fs.makeDirectory(shared, { recursive: true });
      yield* fs.makeDirectory(claude, { recursive: true });
      const alias = path.join(root, "alias");
      yield* fs.symlink(shared, alias);
      const targets: ReadonlyArray<InstallableSkillTarget> = [
        { agentId: "roo", targetDir: alias },
        { agentId: "kilo", targetDir: alias },
      ];
      expect(yield* groupInstallTargetsByDirectory(targets, root)).toEqual([
        { targetDir: shared, agentIds: ["roo", "kilo"] },
      ]);
      yield* fs.remove(alias);
      yield* fs.symlink(claude, alias);
      expect(yield* groupInstallTargetsByDirectory(targets, root)).toEqual([
        { targetDir: shared, agentIds: [] },
        { targetDir: claude, agentIds: ["roo", "kilo"] },
      ]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
