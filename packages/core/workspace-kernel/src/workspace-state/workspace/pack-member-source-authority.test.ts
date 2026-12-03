/**
 * The held side (an accepted Pack lock row) and the requested side (a resolved
 * source) spell one source view identically, whatever each records.
 */

import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import { PackLockEntrySchema } from "../desired/lockfile/schema.js";
import { formatDesiredSourceAuthority } from "./desired-identity.js";
import { packMemberSourceAuthority } from "./pack-member-source-authority.js";

const packFields = {
  identity: { owner: "@acme", name: "toolkit" },
  treeIntegrity: `sha256-tree-v2:${"0".repeat(64)}`,
  manifestVersion: "1.0.0",
  manifestContentIdentity: "e272fb644ffed26bcef51a259a6f986c262b6bd1283c9d200df701af566d2f9b",
  dependencies: { "@acme/skills/review": "^1.0.0" },
};

const acceptedLock = (entry: Record<string, unknown>) =>
  Schema.decodeUnknownSync(PackLockEntrySchema)({ ...packFields, ...entry });

const spelled = (view: Parameters<typeof packMemberSourceAuthority>[0]) =>
  formatDesiredSourceAuthority(packMemberSourceAuthority(view));

describe("packMemberSourceAuthority", () => {
  it.effect("spells a Git source view from the lock and from the resolved source identically", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const url = new URL("https://github.com/acme/toolkit.git");
      const held = spelled({
        kind: "accepted",
        entry: acceptedLock({
          source: { type: "git", url: url.href, path: "vendor/packs/toolkit", revision: "main" },
          resolved: { commit: "c".repeat(40), tree: "b".repeat(40) },
          sourceRoot: "vendor",
        }),
      });
      expect(held).toBe("git:https://github.com/acme/toolkit.git#main//vendor");
      expect(held).toBe(
        spelled({
          kind: "resolved",
          source: { type: "git", url, ref: Option.some("main"), subPath: Option.some("vendor") },
          path,
          baseDir: "/workspace",
        }),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
