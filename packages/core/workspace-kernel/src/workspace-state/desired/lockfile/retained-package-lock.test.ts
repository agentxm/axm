import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { LOCKFILE_VERSION, LockfileSchema, SkillLockEntrySchema } from "./schema.js";

const skill = (name: string, commit = "f1b30f20676a73292d09bee40ee8d20f05de1c64") =>
  Schema.decodeUnknownSync(SkillLockEntrySchema)({
    source: {
      type: "git",
      url: "https://github.com/acme/plugins.git",
      path: `plugins/review/skills/${name}`,
      revision: "main",
      distribution: {
        format: "claude",
        packageRoot: "plugins/review",
        componentPath: `skills/${name}`,
        manifestPath: ".claude-plugin/plugin.json",
      },
    },
    identity: { name },
    resolved: { commit, tree: "917cb8dec8de04b4f32ef3176c531ad91d0c9a99" },
    treeIntegrity: `sha256-tree-v2:${"a".repeat(64)}`,
  });

const encode = Schema.encodeSync(LockfileSchema);

describe("retained package lock codec", () => {
  it("refuses conflicting accepted snapshots for components of one shared package", () => {
    expect(() =>
      encode({
        lockfileVersion: LOCKFILE_VERSION,
        skills: {
          first: skill("first"),
          second: skill("second", "2b068df2dae3d50592eff20b1d7d1a470466eb18"),
        },
      }),
    ).toThrow("conflicting accepted snapshots");
  });
});
