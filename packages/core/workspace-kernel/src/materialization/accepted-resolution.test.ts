import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { SourceHashSchema } from "@agentxm/extension-model/unstable/sources/source-hash";
import type { GitHostedSkillRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { TreeIntegritySchema } from "../workspace-state/index.js";
import { extensionName, handle } from "../workspace-state/testing.js";
import { acceptedResolutionFor } from "./accepted-resolution.js";

const sourceHash = Schema.decodeUnknownSync(SourceHashSchema)("sha256-content");
const treeIntegrity = Schema.decodeUnknownSync(TreeIntegritySchema)(
  `sha256-tree-v2:${"0".repeat(64)}`,
);
const acquired = Option.some({
  sourceHash,
  treeIntegrity,
  workspaceRelativeLocalSourcePath: Option.none<string>(),
});
const skill = {
  name: extensionName("review"),
  description: Option.none<string>(),
  metadata: Option.none<Readonly<Record<string, unknown>>>(),
};

describe("acceptedResolutionFor", () => {
  it.effect("records immutable Git identity under the configured name", () =>
    Effect.gen(function* () {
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

      expect(yield* acceptedResolutionFor({ ref, acquired })).toEqual(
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
    }),
  );
});
