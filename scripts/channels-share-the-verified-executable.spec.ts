import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Schema from "effect/Schema";
import platforms from "@agentxm/cli-maintenance/platforms.json" with { type: "json" };
import { defineSpecification } from "@agentxm/specification-metadata";
import { verifiedBinaryDigests } from "./release-binary.js";
import { makeReleaseSnapshot } from "./release-runtime.js";

export const specification = defineSpecification({
  requirement: "system/installability/channels-share-the-verified-executable",
  title: "Installation channels deliver one verified executable per version and target",
  statement:
    "For each supported release target the native installers, Homebrew where supported and the exact-version optional package selected by axm.sh shall deliver the same verified executable bytes, with the npm launcher preserving process input, output and termination and refusing unsupported or incomplete installations before running AXM.",
  class: "quality",
  characteristic: "installability",
  role: "experience",
  goals: ["platform-reach", "trustworthy-distribution"],
  boundary: "repository",
  boundaryRationale:
    "The package selectors, dependency ordering and producer records are checked against the declared release inventory. Bound binary and installed executions verify process behavior and installed digests.",
  methods: ["contract", "example"],
  derivedFrom: ["system/installability/product-installs-through-supported-channels"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      name: Schema.String,
      version: Schema.String,
      os: Schema.optional(Schema.Array(Schema.String)),
      cpu: Schema.optional(Schema.Array(Schema.String)),
      libc: Schema.optional(Schema.Array(Schema.String)),
      optionalDependencies: Schema.optional(Schema.Record(Schema.String, Schema.String)),
    }),
  ),
);

describe("One executable per target", () => {
  it.effect(
    "selects each native package with exact version semantics before publishing the launcher",
    () =>
      Effect.gen(function* () {
        const { packages } = yield* makeReleaseSnapshot(undefined, root);
        const cli = manifest(readFileSync(join(root, "apps/cli/package.json"), "utf8"));
        const names = packages.map((pkg) => pkg.name);
        for (const target of platforms) {
          const pkg = packages.find((pkg) => pkg.name === target.packageName);
          if (!pkg) throw new Error(`Missing release package ${target.packageName}`);
          expect(names.indexOf(pkg.name)).toBeLessThan(names.indexOf(cli.name));
          expect(cli.optionalDependencies?.[pkg.name]).toBe("workspace:*");
          const actual = manifest(readFileSync(join(root, pkg.path), "utf8"));
          expect(actual.version).toBe(cli.version);
          expect(actual.os).toEqual([target.platform]);
          expect(actual.cpu).toEqual([target.arch]);
          expect(actual.libc).toEqual(target.platform === "linux" ? ["glibc"] : undefined);
        }
      }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "rejects a relabeled version, different revision, missing executable and swapped target",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const dir = yield* fs.makeTempDirectoryScoped({ prefix: "axm-producer-test-" });
        const version = "1.2.3-preview.10.abcdef012345";
        const commit = "a".repeat(40);
        for (const { binaryName: binary } of platforms) {
          const file = join(dir, binary);
          yield* fs.writeFileString(file, binary);
          const sha256 = createHash("sha256").update(binary).digest("hex");
          yield* fs.writeFileString(
            `${file}.json`,
            JSON.stringify({ binary, version, commit, sha256 }),
          );
        }
        expect((yield* verifiedBinaryDigests(dir, version, commit)).size).toBe(5);
        expect((yield* Effect.flip(verifiedBinaryDigests(dir, "1.2.3", commit))).message).toContain(
          "Producer mismatch",
        );
        expect(
          (yield* Effect.flip(verifiedBinaryDigests(dir, version, "b".repeat(40)))).message,
        ).toContain("Producer mismatch");
        const file = join(dir, "axm-darwin-arm64");
        yield* fs.copyFile(join(dir, "axm-darwin-x64"), file);
        expect((yield* Effect.flip(verifiedBinaryDigests(dir, version, commit))).message).toContain(
          "Producer mismatch",
        );
        yield* fs.remove(file);
        expect((yield* Effect.flip(verifiedBinaryDigests(dir, version, commit)))._tag).toBe(
          "PlatformError",
        );
      }).pipe(Effect.provide(NodeServices.layer)),
  );
});
