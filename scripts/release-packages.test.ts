import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { ReleaseSnapshot } from "./release-runtime.js";
import type { ReleasePackage } from "./release-cohort.js";
import {
  RELEASE_COHORT_MANIFEST,
  stampBootstrapManifest,
  validatePack,
  validateReleaseCohort,
  validateReleaseCohortManifest,
} from "./release-packages.js";

// A controlled cohort makes these artifact validators independent of checkout inventory.
const cohort: readonly ReleasePackage[] = [
  "@agentxm/extension-model",
  "@agentxm/extension-content",
  "@agentxm/registry-protocol",
  "@agentxm/specification-metadata",
  "@agentxm/workspace-conventions",
  "axm.sh",
].map((name) => ({
  name,
  path: `${name}/package.json`,
  project: name,
  tarballPrefix: `${name.replace(/^@/u, "").replace(/\//gu, "-")}-`,
}));
const snapshot = ReleaseSnapshot.of({
  describe: "artifact fixture",
  root: process.cwd(),
  packages: cohort,
  read: () => Effect.die("Artifact validators must not read source descriptors."),
});

const commit = "a".repeat(40);
const version = "1.2.3";
const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

const manifest = () => ({
  schemaVersion: 1,
  commit,
  version,
  packages: cohort.map((pkg) => ({
    name: pkg.name,
    filename: `${pkg.tarballPrefix}${version}.tgz`,
    integrity: "sha512-candidate",
  })),
});

describe("release cohort artifact manifest", () => {
  it("rejects wrong commit, wrong version, and incomplete metadata", () => {
    expect(() =>
      validateReleaseCohortManifest(manifest(), version, "b".repeat(40), cohort),
    ).toThrow("commit");
    expect(() => validateReleaseCohortManifest(manifest(), "1.2.4", commit, cohort)).toThrow(
      "version",
    );
    const incomplete = manifest();
    incomplete.packages.pop();
    expect(() => validateReleaseCohortManifest(incomplete, version, commit, cohort)).toThrow(
      "incomplete",
    );
  });

  it("rejects a renamed or duplicated cohort member", () => {
    const renamed = manifest();
    const first = renamed.packages[0];
    if (first === undefined) throw new Error("Expected release cohort package fixture.");
    first.filename = "wrong.tgz";
    expect(() => validateReleaseCohortManifest(renamed, version, commit, cohort)).toThrow(
      first.name,
    );
  });

  it.effect("rejects a tarball whose bytes do not match the recorded integrity", () =>
    Effect.gen(function* () {
      const directory = mkdtempSync(join(tmpdir(), "axm-release-cohort-test-"));
      temporaryDirectories.push(directory);
      const candidate = manifest();
      writeFileSync(join(directory, RELEASE_COHORT_MANIFEST), JSON.stringify(candidate));
      const first = candidate.packages[0];
      if (first === undefined) throw new Error("Expected release cohort package fixture.");
      writeFileSync(join(directory, first.filename), "different bytes");

      const failure = yield* Effect.flip(
        validateReleaseCohort(directory, version, commit, new Map()),
      );
      expect(failure.message).toContain(
        `Release cohort integrity mismatch: ${first.name}@${version}`,
      );
    }).pipe(Effect.provideService(ReleaseSnapshot, snapshot), Effect.provide(NodeServices.layer)),
  );
});

describe("bootstrap cohort manifests", () => {
  it("pins only intra-cohort runtime dependencies to the exact preview version", () => {
    const preview = "0.31.1-preview.123.abcdef012345";
    const stamped: unknown = JSON.parse(
      stampBootstrapManifest(
        JSON.stringify({
          name: "@fixture/package",
          version: "0.31.1",
          dependencies: {
            "@agentxm/extension-model": "catalog:",
            effect: "catalog:",
          },
          optionalDependencies: {
            "@agentxm/registry-protocol": "catalog:",
          },
          peerDependencies: {
            "@agentxm/extension-content": "catalog:",
          },
          devDependencies: {
            "@agentxm/specification-metadata": "catalog:",
          },
        }),
        "package.json",
        preview,
        cohort,
      ),
    );

    expect(stamped).toEqual({
      name: "@fixture/package",
      version: preview,
      dependencies: {
        "@agentxm/extension-model": preview,
        effect: "catalog:",
      },
      optionalDependencies: {
        "@agentxm/registry-protocol": preview,
      },
      peerDependencies: {
        "@agentxm/extension-content": preview,
      },
      devDependencies: {
        "@agentxm/specification-metadata": "catalog:",
      },
    });
  });
});

const packedFixture = (fields: Record<string, unknown> = {}) => {
  const directory = mkdtempSync(join(tmpdir(), "axm-package-contract-"));
  temporaryDirectories.push(directory);
  const packageRoot = join(directory, "package");
  const files = {
    "package.json": JSON.stringify({
      name: "@fixture/package-contract",
      version,
      type: "module",
      exports: { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } },
      ...fields,
    }),
    "dist/index.js": "export const value = 1;\n",
    "dist/index.d.ts": "export declare const value: number;\n",
  };
  for (const [path, content] of Object.entries(files)) {
    const destination = join(packageRoot, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, content);
  }
  const tarball = join(directory, "fixture.tgz");
  execFileSync("tar", ["-czf", tarball, "-C", directory, "package"], {
    env: { ...process.env, COPYFILE_DISABLE: "1" },
  });
  return tarball;
};

describe("packed package contracts", () => {
  it.effect("rejects a published entry whose declarations are missing", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        validatePack(
          packedFixture({
            exports: { ".": { types: "./dist/missing.d.ts", default: "./dist/index.js" } },
          }),
          "@fixture/package-contract",
          version,
        ),
      );
      expect(failure.message).toContain("Invalid packed package @fixture/package-contract@1.2.3");
    }).pipe(Effect.provideService(ReleaseSnapshot, snapshot), Effect.provide(NodeServices.layer)),
  );

  it.effect("still requires the CLI to publish a compiled bin", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        validatePack(
          packedFixture({ name: "axm.sh", bin: { axm: "./src/main.ts" } }),
          "axm.sh",
          version,
        ),
      );
      expect(failure.message).toContain("Packed CLI must expose its compiled bin");
    }).pipe(Effect.provideService(ReleaseSnapshot, snapshot), Effect.provide(NodeServices.layer)),
  );

  it.effect("rejects the CLI tarball when its root README is missing", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        validatePack(
          packedFixture({ name: "axm.sh", bin: { axm: "./dist/src/npm-launcher.js" } }),
          "axm.sh",
          version,
        ),
      );
      expect(failure.message).toContain("Expected exactly one package/README.md");
    }).pipe(Effect.provideService(ReleaseSnapshot, snapshot), Effect.provide(NodeServices.layer)),
  );

  it.effect("still rejects nonportable dependency references", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.flip(
        validatePack(
          packedFixture({ dependencies: { local: "workspace:^" } }),
          "@fixture/package-contract",
          version,
        ),
      );
      expect(failure.message).toContain("Nonportable packed dependency: local");
    }).pipe(Effect.provideService(ReleaseSnapshot, snapshot), Effect.provide(NodeServices.layer)),
  );

  it.effect("rejects a ranged dependency inside a bootstrap cohort", () =>
    Effect.gen(function* () {
      const preview = "0.31.1-preview.123.abcdef012345";
      const failure = yield* Effect.flip(
        validatePack(
          packedFixture({
            version: preview,
            dependencies: { "@agentxm/extension-model": `^${preview}` },
          }),
          "@fixture/package-contract",
          preview,
        ),
      );
      expect(failure.message).toContain("bootstrap cohort dependency must be exact");
    }).pipe(Effect.provideService(ReleaseSnapshot, snapshot), Effect.provide(NodeServices.layer)),
  );
});

/**
 * Supersedes the retired specification identity
 * `system/process/dependency-installation-defers-cli-bin`
 * (see `specifications/disposition-ledger.json`): workspace installation must
 * not advertise the unbuilt executable for bin linking, and the published
 * package must expose `axm` at its compiled entry point.
 */
describe("CLI package bin ownership", () => {
  it("defers the compiled executable mapping to publication", () => {
    const repoRoot = resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
    const manifestJson: unknown = JSON.parse(
      readFileSync(join(repoRoot, "apps/cli/package.json"), "utf8"),
    );
    expect(manifestJson).not.toHaveProperty("bin");
    expect(manifestJson).toHaveProperty("publishConfig.bin.axm", "./dist/src/npm-launcher.js");
    expect(manifestJson).toHaveProperty("files", expect.arrayContaining(["dist/src/"]));
  });
});
