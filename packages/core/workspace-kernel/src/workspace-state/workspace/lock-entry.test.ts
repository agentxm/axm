import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { SkillLockEntrySchema } from "../desired/lockfile/schema.js";
import type { SourceHostConfig } from "../desired/settings/schema.js";
import { lockEntryToRef, lockEntryMatchesSourceLocator } from "./lock-entry.js";
import { LockEntryEndpointConflict } from "./errors.js";

const treeIntegrity = `sha256-tree-v2:${"0".repeat(64)}`;

describe("lock entry source authority", () => {
  it.effect("blocks reconstruction after a named Registry endpoint change", () =>
    Effect.gen(function* () {
      const path = yield* Path.Path;
      const registryEntry = Schema.decodeUnknownSync(SkillLockEntrySchema)({
        source: { type: "registry", url: "https://registry.example.test" },
        identity: { owner: "@acme", name: "review" },
        resolved: {
          version: "1.0.0",
          integrity:
            "sha512-W6hmaNcCrEx5sOAbpgd9XOw+u68VBl+mKXJFoIxt5kihKN1+FVD/jdm1bqL40gSWuROKd0lEc0d45/aL2aNWqg==",
          publisherBindingId: "hbnd_review",
        },
        treeIntegrity,
      });
      const configured = {
        type: "registry",
        name: "enterprise",
        location: decodeRegistryEndpointSync("https://registry.changed.test"),
      } satisfies SourceHostConfig;

      const error = yield* lockEntryToRef
        .skill("review", registryEntry, {
          baseDir: "/workspace",
          path,
          scope: "project",
          registrySourceName: "enterprise",
          getConfiguredSourceByName: (name) =>
            Effect.succeed(name === configured.name ? Option.some(configured) : Option.none()),
        })
        .pipe(Effect.flip);

      expect(error).toBeInstanceOf(LockEntryEndpointConflict);
      if (error instanceof LockEntryEndpointConflict) {
        expect(error.acceptedEndpoint).toBe("https://registry.example.test");
        expect(error.resolvedEndpoint).toBe("https://registry.changed.test");
      }
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

describe("lock entry source matching", () => {
  it.each([
    ["git://git.example.test/collection.git#axm:path=skills&ref=main", true],
    ["git://git.example.test/collection.git#axm:path=skills%2Fother&ref=main", false],
    ["git://git.example.test/collection.git#other", false],
    ["git://git.example.test/other.git#main", false],
  ])("compares the accepted Git member against containing views: %s", (locator, matches) => {
    const accepted = Schema.decodeUnknownSync(SkillLockEntrySchema)({
      source: {
        type: "git",
        url: "git://git.example.test/collection.git",
        path: "skills/review",
        revision: "main",
      },
      identity: { name: "review" },
      resolved: {
        commit: "705f74ba5bd5309ca9e6a3de50df9ea722fb280c",
        tree: "ed6943172cbca1a76031511bef0b5d3c6ba9bdca",
      },
      treeIntegrity,
    });
    expect(lockEntryMatchesSourceLocator(accepted, locator)).toBe(matches);
  });
});
