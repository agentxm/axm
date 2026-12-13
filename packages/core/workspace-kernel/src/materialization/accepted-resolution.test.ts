import * as NodePath from "@effect/platform-node/NodePath";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import type {
  GitHostedSkillRef,
  LocalSkillRef,
} from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { TreeIntegritySchema } from "../workspace-state/index.js";
import { extensionName, handle } from "../workspace-state/testing.js";
import { acceptedResolutionFor } from "./index.js";

const treeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema)(
  `sha256-tree-v2:${"0".repeat(64)}`,
);
const materialization = Option.some({ treeIntegrity: Option.some(treeIntegrity) });
const skill = {
  name: extensionName("review"),
  description: Option.none<string>(),
  metadata: Option.none<Readonly<Record<string, unknown>>>(),
};

const localSkill: LocalSkillRef = {
  type: "skill",
  refType: "local",
  name: skill.name,
  skill,
  portable: true,
  source: { type: "local", path: "original" },
  location: "D:/checkout/review",
};

describe("acceptedResolutionFor", () => {
  it.effect("keeps the selected package path even when the checkout moved", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const ref: LocalSkillRef = { ...localSkill, sourcePath: "vendor/review" };
      const resolution = yield* acceptedResolutionFor({
        ref,
        path,
        baseDir: "D:/checkout",
        materialization,
      });
      expect(Option.getOrThrow(resolution).entry).toEqual({
        source: { type: "path", path: "vendor/review" },
        identity: { name: skill.name },
        resolved: { tree: treeIntegrity },
        treeIntegrity,
      });
    }).pipe(Effect.provide(NodePath.layerWin32)),
  );

  it.effect("derives a workspace-relative path from the decoded file URL", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const baseDir = path.resolve("workspace");
      const location = yield* path.toFileUrl(path.join(baseDir, "review tools"));
      const ref: LocalSkillRef = { ...localSkill, location: location.href };
      const resolution = yield* acceptedResolutionFor({ ref, path, baseDir, materialization });
      expect(Option.getOrThrow(resolution).entry.source).toEqual({
        type: "path",
        path: "review tools",
      });
    }).pipe(Effect.provide(NodePath.layer)),
  );

  it.effect("retains the original source when drives have no relative path", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const resolution = yield* acceptedResolutionFor({
        ref: localSkill,
        path,
        baseDir: "C:/workspace",
        materialization,
      });
      expect(Option.getOrThrow(resolution).entry.source).toEqual({
        type: "path",
        path: "original",
      });
    }).pipe(Effect.provide(NodePath.layerWin32)),
  );

  it.effect("refuses a local lock entry without an acquired tree", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      for (const missing of [Option.none(), Option.some({ treeIntegrity: Option.none() })]) {
        const failure = yield* Effect.flip(
          acceptedResolutionFor({
            ref: localSkill,
            path,
            baseDir: "D:/checkout",
            materialization: missing,
          }),
        );
        expect(failure).toMatchObject({
          _tag: "InstallStateMissing",
          type: "skill",
          name: "review",
        });
      }
    }).pipe(Effect.provide(NodePath.layerWin32)),
  );

  it.effect("records immutable Git identity under the configured name", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const ref: GitHostedSkillRef = {
        type: "skill",
        refType: "git-hosted",
        owner: handle("@acme"),
        name: extensionName("review"),
        skill,
        source: {
          type: "git",
          url: new URL("https://github.com/acme/extensions.git"),
          ref: Option.some("main"),
          subPath: Option.some("skills/review"),
        },
        location: "file:///tmp/clone",
        sourcePath: "skills/review",
        gitCommitSha: "commit-123",
        gitTreeSha: "tree-456",
      };

      expect(
        yield* acceptedResolutionFor({ ref, path, baseDir: "/workspace", materialization }),
      ).toEqual(
        Option.some({
          key: "review",
          entry: {
            source: {
              type: "git",
              url: new URL("https://github.com/acme/extensions.git"),
              revision: "main",
              path: "skills/review",
            },
            identity: { owner: handle("@acme"), name: extensionName("review") },
            resolved: { commit: "commit-123", tree: "tree-456" },
            treeIntegrity,
          },
        }),
      );
    }).pipe(Effect.provide(NodePath.layerPosix)),
  );
});
