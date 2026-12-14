import { createHash } from "node:crypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { defineSpecification } from "@agentxm/specification-metadata";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import YAML from "yaml";

import {
  CHECKSUM_MANIFEST,
  EXPECTED_BINARY_ASSETS,
  EXPECTED_CONTENT_ASSETS,
  EXPECTED_RELEASE_ASSETS,
  validateReleaseAssets,
} from "./release-checksums.js";
import { produceReleaseContent } from "./release-content.js";
import { readReleaseWorkflow } from "./release-workflow-graph.js";

export const specification = defineSpecification({
  requirement: "system/process/release-cohort-includes-site-content",
  title: "Release cohort includes public site content",
  statement:
    "Each stable release shall publish the three native installers and setup.md guide, the generated agent catalog and CLI reference, and eleven generated JSON Schemas as immutable GitHub Release assets from the exact release commit, in addition to the five native binaries and their binaries-only SHA256SUMS manifest, and shall reject any undeclared release asset.",
  class: "process",
  role: "supporting",
  goals: ["trustworthy-distribution", "dependable-change-process"],
  boundary: "repository",
  boundaryRationale:
    "The committed CI and publication workflows define the exact producer, artifact inventory, and immutable GitHub Release publication path.",
  methods: ["contract"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [
    "The generated agent catalog, CLI reference, schemas, native installers, and setup guide in the release commit are the content intended for that release.",
  ],
  openQuestions: [],
});

const repositoryRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

describe("Release site-content cohort", () => {
  it.effect("stages exactly seventeen content assets from the release checkout", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-release-site-content-" });
      yield* produceReleaseContent(repositoryRoot, directory);
      for (const name of EXPECTED_BINARY_ASSETS) {
        yield* fs.writeFileString(join(directory, name), `binary:${name}`);
      }
      const checksums = [...EXPECTED_BINARY_ASSETS]
        .sort()
        .map((name) => `${createHash("sha256").update(`binary:${name}`).digest("hex")}  ${name}`)
        .join("\n");
      yield* fs.writeFileString(join(directory, CHECKSUM_MANIFEST), `${checksums}\n`);
      const validated = yield* validateReleaseAssets(directory);
      for (const name of ["install.sh", "install.cmd", "install.ps1", "setup.md"]) {
        expect(yield* fs.readFile(join(directory, name))).toEqual(
          yield* fs.readFile(join(repositoryRoot, "apps/cli/site-content", name)),
        );
      }
      expect(EXPECTED_CONTENT_ASSETS).toHaveLength(17);
      expect(EXPECTED_RELEASE_ASSETS).toHaveLength(23);
      expect([...validated.keys()]).toEqual([...EXPECTED_BINARY_ASSETS].sort());
      expect((yield* fs.readDirectory(directory)).sort()).toEqual(
        [...EXPECTED_RELEASE_ASSETS].sort(),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect("produces one exact-commit CI artifact and downloads it before publication", () =>
    Effect.sync(() => {
      const ci: unknown = YAML.parse(
        readFileSync(join(repositoryRoot, ".github/workflows/ci.yml"), "utf8"),
      );
      const serializedCi = JSON.stringify(ci);
      expect(serializedCi).toContain("axm:produce-release-content");
      expect(serializedCi).toContain("axm-release-content-${{ github.sha }}");

      const release = readReleaseWorkflow().jobs["release"];
      expect(release?.steps.some((step) => step.run?.includes("axm:download-ci-artifacts"))).toBe(
        true,
      );
      const distributor = readFileSync(
        join(repositoryRoot, "scripts/distribute-release.ts"),
        "utf8",
      );
      expect(distributor).toMatch(/Effect\.forEach\(\s*EXPECTED_RELEASE_ASSETS\s*,/u);
      expect(distributor).toContain("publishImmutableCohort");
    }),
  );
});
