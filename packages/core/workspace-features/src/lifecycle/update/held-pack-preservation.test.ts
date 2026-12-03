import * as fs from "node:fs";
import * as nodePath from "node:path";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import {
  applyInstall,
  fileRegistryPackagePath,
  installRequest,
  makeInstallWorld,
} from "../../testing/install-world.js";
import { targetedUpdateRequest } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

const MEMBER = "@acme/skills/member";
const dependencies = { [MEMBER]: "^1.0.0" };

const PackIndex = Schema.fromJsonString(
  Schema.StructWithRest(
    Schema.Struct({ versions: Schema.Array(Schema.Record(Schema.String, Schema.Unknown)) }),
    [Schema.Record(Schema.String, Schema.Unknown)],
  ),
);

/** Yank one published Pack release in place, as the fixture writer has no such option. */
const yankPackVersion = (indexPath: string, version: string, yankedAt: string) =>
  Effect.gen(function* () {
    const index = yield* Schema.decodeUnknownEffect(PackIndex)(fs.readFileSync(indexPath, "utf8"));
    const versions = index.versions.map((entry) =>
      entry["version"] === version ? { ...entry, yankedAt } : entry,
    );
    fs.writeFileSync(indexPath, `${JSON.stringify({ ...index, versions }, null, 2)}\n`);
  });

describe("a targeted Pack update held by release age", () => {
  it.effect("blocks when a member's accepted tree was edited", () => {
    const { workspace, registry, cleanup } = makeInstallWorld();
    registry.writeSkill("member", [{ version: "1.0.0", body: "Member guidance." }]);
    registry.writePack("toolkit", [{ version: "1.0.0", dependencies }]);
    const packIndex = nodePath.join(
      registry.root,
      "extensions",
      "@acme",
      "packs",
      "toolkit",
      "index.json",
    );
    const memberRoot = nodePath.join(
      workspace.root,
      fileRegistryPackagePath(registry, "skills", "member"),
    );
    return workspace
      .provide(
        Effect.gen(function* () {
          yield* applyInstall(
            installRequest({
              type: "pack",
              subject: { kind: "source", source: "@acme/packs/toolkit@^1.0.0" },
            }),
          );
          const published = DateTime.formatIso(yield* DateTime.now);
          // The accepted release is yanked, so it is no floor, and the only
          // other release in range is still under age.
          registry.writePack("toolkit", [
            { version: "1.0.0", dependencies },
            { version: "1.1.0", dependencies, published },
          ]);
          yield* yankPackVersion(packIndex, "1.0.0", published);
          fs.writeFileSync(nodePath.join(memberRoot, "local.md"), "Local edit\n");

          const candidate = yield* UpdateExtensions.prepare(
            targetedUpdateRequest({ source: "@acme/packs/toolkit" }),
          );
          expect(candidate).toMatchObject({
            outcome: "blocked",
            reference: "release-age-held",
          });
        }),
      )
      .pipe(Effect.provide(NodeServices.layer), Effect.ensuring(Effect.sync(cleanup)));
  });
});
