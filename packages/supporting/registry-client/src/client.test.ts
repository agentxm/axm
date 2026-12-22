/**
 * Tests for the file-backed (local) Registry client.
 */

import { execSync, type ExecSyncOptions } from "node:child_process";
import { Hash } from "node:crypto";
import { vi } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { describe, expect, layer } from "@effect/vitest";

import { sha512Integrity } from "@agentxm/host-primitives";
import type {
  ExtensionIndex,
  VersionEntry,
} from "@agentxm/registry-protocol/unstable/registry/schema";
import { createLocalRegistryClient } from "./local-client.js";
import {
  PUBLICATION_SET_CONTRACT,
  archiveSha256Hex,
} from "@agentxm/registry-protocol/unstable/registry/publication-set";
import {
  CompanionPackageSchema,
  type CompanionPackage,
} from "@agentxm/extension-model/unstable/package-urls";
import {
  at,
  dependencyConstraints,
  exactVersion,
  extensionName,
  handle,
  agentExtensionRecommendation,
  packageType,
  versionRange,
} from "./test-helpers.js";

/** Resolve FileSystem + Path and create a local registry client in one step. */
const makeLocalClient = (registryRoot: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    return createLocalRegistryClient(registryRoot, fs, path);
  });

const decodeCompanionPackage = Schema.decodeUnknownSync(CompanionPackageSchema);

const companionPackage = (purl: string): CompanionPackage => decodeCompanionPackage({ purl });

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

interface TestVersionEntryOverrides {
  readonly version?: string;
  readonly published?: DateTime.Utc;
  readonly integrity?: string;
  readonly dependencies?: Record<string, string>;
  readonly packages?: ReadonlyArray<CompanionPackage>;
}

const makeVersionEntry = (overrides?: TestVersionEntryOverrides): VersionEntry => ({
  version: exactVersion(overrides?.version ?? "1.0.0"),
  published: DateTime.makeUnsafe("2025-01-01T00:00:00Z"),
  integrity: "sha512-AAAA==",
  ...(overrides?.published === undefined ? {} : { published: overrides.published }),
  ...(overrides?.integrity === undefined ? {} : { integrity: overrides.integrity }),
  ...(overrides?.dependencies === undefined
    ? {}
    : { dependencies: dependencyConstraints(overrides.dependencies) }),
  ...(overrides?.packages === undefined ? {} : { packages: overrides.packages }),
});

interface TestIndexOverrides {
  readonly name?: string;
  readonly owner?: string;
  readonly type?: ExtensionIndex["type"];
  readonly publisherBindingId?: string;
  readonly description?: string;
  readonly repository?: string;
  readonly license?: string;
  readonly authors?: ExtensionIndex["authors"];
  readonly versions?: ReadonlyArray<VersionEntry>;
}

const makeIndex = (overrides?: TestIndexOverrides): ExtensionIndex => ({
  name: extensionName(overrides?.name ?? "my-skill"),
  owner: handle(overrides?.owner ?? "@test"),
  type: "skill",
  publisherBindingId: overrides?.publisherBindingId ?? "hbnd_test",
  archival: null,
  deprecation: null,
  versions: overrides?.versions ?? [makeVersionEntry()],
  ...(overrides?.type === undefined ? {} : { type: overrides.type }),
  ...(overrides?.description === undefined ? {} : { description: overrides.description }),
  ...(overrides?.repository === undefined ? {} : { repository: overrides.repository }),
  ...(overrides?.license === undefined ? {} : { license: overrides.license }),
  ...(overrides?.authors === undefined ? {} : { authors: overrides.authors }),
});

const makeIndexArgs = (name = "my-skill", owner = "@test") => ({
  owner: handle(owner),
  type: "skill" as const,
  name: extensionName(name),
});

const noVisibilityInput = { intent: null, request: null } as const;
const publicVisibilityInput = { intent: null, request: "public" } as const;

const makePackageVersion = (value: string) =>
  /[\^~*<>\s]/.test(value) ? versionRange(value) : exactVersion(value);

const makePackageArgs = (name = "my-skill", version?: string, owner = "@test") => ({
  ...makeIndexArgs(name, owner),
  version: version === undefined ? Option.none() : Option.some(makePackageVersion(version)),
});

const makeDetectedPackage = (type: string, name: string) => ({
  type: packageType(type),
  name,
});

const makePublishArgs = (
  archive: Uint8Array,
  metadata: VersionEntry,
  version = "1.0.0",
  name = "my-skill",
  owner = "@test",
) => ({
  owner: handle(owner),
  type: "skill" as const,
  name: extensionName(name),
  version: exactVersion(version),
  archive,
  metadata,
  visibilityInput: { intent: null, request: null },
});

/** Create a minimal zip archive with a single file. */
const createTestZip = (fileName: string, content: string): Uint8Array => {
  const dir = mkdtempSync(nodePath.join(tmpdir(), "test-zip-"));
  try {
    writeFileSync(nodePath.join(dir, fileName), content);
    const opts: ExecSyncOptions = { stdio: "pipe" };
    execSync(`cd "${dir}" && zip -q archive.zip "${fileName}"`, opts);
    return readFileSync(nodePath.join(dir, "archive.zip"));
  } finally {
    rmSync(dir, { recursive: true });
  }
};

const makeRegistryDir = (): string => mkdtempSync(nodePath.join(tmpdir(), "test-registry-"));

layer(NodeServices.layer, { excludeTestServices: true })((it) => {
  describe("LocalRegistryClient.getExtensionArchive", () => {
    it.effect("refuses an exact archive without current index evidence", () => {
      const registryRoot = makeRegistryDir();
      const skillDir = nodePath.join(registryRoot, "extensions", "@test", "skills", "my-skill");
      const archive = createTestZip("SKILL.md", "# My Skill");

      return Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        yield* fs.makeDirectory(skillDir, { recursive: true });
        yield* fs.writeFile(nodePath.join(skillDir, "1.0.0.zip"), archive);

        const client = yield* makeLocalClient(registryRoot);
        const result = yield* client
          .getExtensionArchive({
            ...makeIndexArgs("my-skill"),
            exact: {
              version: exactVersion("1.0.0"),
              integrity: sha512Integrity(archive),
              publisherBindingId: "hbnd_test",
              lifecycleWarnings: ["Previously selected version is deprecated"],
            },
          })
          .pipe(Effect.result);

        expect(result._tag).toBe("Failure");
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      );
    });

    it.effect("resolves archive from semver range constraint", () => {
      const registryRoot = makeRegistryDir();
      const skillDir = nodePath.join(registryRoot, "extensions", "@test", "skills", "my-skill");
      const archiveV015 = createTestZip("SKILL.md", "# My Skill v0.1.5");
      const archiveV020 = createTestZip("SKILL.md", "# My Skill v0.2.0");

      return Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        yield* fs.makeDirectory(skillDir, { recursive: true });
        yield* fs.writeFileString(
          nodePath.join(skillDir, "index.json"),
          JSON.stringify(
            makeIndex({
              versions: [
                makeVersionEntry({
                  version: "0.2.0",
                  integrity: sha512Integrity(archiveV020),
                }),
                makeVersionEntry({
                  version: "0.1.5",
                  integrity: sha512Integrity(archiveV015),
                }),
              ],
            }),
          ),
        );
        yield* fs.writeFile(nodePath.join(skillDir, "0.1.5.zip"), archiveV015);
        yield* fs.writeFile(nodePath.join(skillDir, "0.2.0.zip"), archiveV020);

        const client = yield* makeLocalClient(registryRoot);
        const { archive: bytes } = yield* client.getExtensionArchive(
          makePackageArgs("my-skill", "^0.1.0"),
        );

        expect(bytes.length).toBe(archiveV015.length);
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      );
    });
  });

  it.effect(
    "a visibility write reselects the file index and reuses only the exact revision input",
    () =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* host.makeTempDirectoryScoped({
          prefix: "axm-local-visibility-revision-",
        });
        const directory = path.join(root, "extensions", "@test", "skills", "my-skill");
        const index = path.join(directory, "index.json");
        yield* host.makeDirectory(directory, { recursive: true });
        yield* host.writeFileString(index, JSON.stringify(makeIndex()));
        let reads = 0;
        const io = FileSystem.make({
          ...host,
          readFile: (file) =>
            Effect.suspend(() => {
              if (file === index) reads++;
              return host.readFile(file);
            }),
        });
        const client = createLocalRegistryClient(root, io, path);
        const frames = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (spy) => Effect.sync(() => spy.mockRestore()),
        );
        const query = client.getExtensionVisibility({ ...makeIndexArgs(), intent: null });
        const original = yield* query;
        if (original.actual === null) throw new Error("missing fixture visibility");
        const change = {
          target: original.target,
          visibility: "public",
          revision: original.actual.revision,
          authority: { kind: "operator" },
        } as const;
        expect((yield* client.updateExtensionVisibility(change)).result).toBe("already-satisfied");
        expect(reads).toBe(2);
        expect(frames.mock.calls).toHaveLength(1);
        yield* host.writeFileString(
          index,
          JSON.stringify({ ...makeIndex(), visibility: "private" }),
        );
        expect(yield* Effect.flip(client.updateExtensionVisibility(change))).toMatchObject({
          category: "conflict",
        });
        expect(reads).toBe(3);
        expect(frames.mock.calls).toHaveLength(2);
        expect((yield* query).actual?.value).toBe("private");
        expect(frames.mock.calls).toHaveLength(2);
      }).pipe(Effect.scoped),
  );

  describe("LocalRegistryClient.previewExtensionPublishes", () => {
    it.effect("evaluates two packs' constraints independently against shared extension facts", () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const registryRoot = yield* fs.makeTempDirectoryScoped({ prefix: "axm-pack-preview-" });
        const skillDir = path.join(registryRoot, "extensions", "@test", "skills", "my-skill");
        yield* fs.makeDirectory(skillDir, { recursive: true });
        yield* fs.writeFileString(path.join(skillDir, "index.json"), JSON.stringify(makeIndex()));
        const client = createLocalRegistryClient(registryRoot, fs, path);
        const dependency = { ...makeIndexArgs(), range: versionRange("^1.0.0") };
        const preview = yield* client.previewExtensionPublishes({
          contract: PUBLICATION_SET_CONTRACT,
          candidates: [
            { name: "first", range: "^1.0.0" },
            { name: "second", range: "^2.0.0" },
          ].map(({ name, range }) => ({
            target: {
              owner: handle("@test"),
              type: "pack",
              name: extensionName(name),
              version: exactVersion("1.0.0"),
            },
            participation: "publish",
            archiveSha256Hex: archiveSha256Hex(new Uint8Array([1])),
            visibility: publicVisibilityInput,
            pack: { dependencies: [{ ...dependency, range: versionRange(range) }] },
          })),
        });
        expect(preview.packs.find((pack) => pack.target.name === "first")).toMatchObject({
          status: "admitted",
          findings: [],
          resolutions: [{ dependency, effectiveVersion: "1.0.0" }],
        });
        expect(preview.packs.find((pack) => pack.target.name === "second")).toMatchObject({
          status: "blocked",
          findings: [{ reason: "range-unsatisfied", dependency: { range: "^2.0.0" } }],
          resolutions: [],
        });
      }).pipe(Effect.scoped),
    );

    it.effect("preserves existing visibility when an override is requested", () => {
      const registryRoot = makeRegistryDir();
      const skillDir = nodePath.join(registryRoot, "extensions", "@test", "skills", "my-skill");
      return Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        yield* fs.makeDirectory(skillDir, { recursive: true });
        yield* fs.writeFileString(
          nodePath.join(skillDir, "index.json"),
          JSON.stringify({ ...makeIndex(), visibility: "private" }),
        );
        const client = yield* makeLocalClient(registryRoot);

        const preview = yield* client.previewExtensionPublishes({
          contract: PUBLICATION_SET_CONTRACT,
          candidates: [
            {
              target: { ...makeIndexArgs(), version: exactVersion("2.0.0") },
              participation: "publish",
              archiveSha256Hex: archiveSha256Hex(new Uint8Array([1])),
              visibility: publicVisibilityInput,
            },
          ],
        });
        const result = preview.candidates[0];

        expect(result?.kind).toBe("resolved");
        if (result?.kind === "resolved") {
          expect(result.visibility.resolved?.value).toBe("private");
        }
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      );
    });
  });

  describe("LocalRegistryClient.publishExtension", () => {
    it.effect("rejects a stale preview condition before writing", () => {
      const registryRoot = makeRegistryDir();
      const archive = createTestZip("SKILL.md", "stale content");
      const skillDir = nodePath.join(registryRoot, "extensions", "@test", "skills", "my-skill");

      return Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const integrity = sha512Integrity(archive);
        const entry = makeVersionEntry({ integrity });
        const client = yield* makeLocalClient(registryRoot);
        const previewResponse = yield* client.previewExtensionPublishes({
          contract: PUBLICATION_SET_CONTRACT,
          candidates: [
            {
              target: { ...makeIndexArgs(), version: exactVersion("1.0.0") },
              participation: "publish",
              archiveSha256Hex: archiveSha256Hex(archive),
              visibility: noVisibilityInput,
            },
          ],
        });
        const preview = previewResponse.candidates[0];
        if (preview?.kind !== "resolved" || preview.condition === undefined)
          throw new Error("Expected a publishable version with a Registry condition");
        yield* fs.makeDirectory(skillDir, { recursive: true });
        yield* fs.writeFileString(
          nodePath.join(skillDir, "index.json"),
          JSON.stringify({ ...makeIndex(), visibility: "private" }),
        );

        const result = yield* client
          .publishExtension({
            ...makePublishArgs(archive, entry),
            condition: preview.condition,
            publicationSetDigest: previewResponse.publicationSetDigest,
            publicationDescriptorDigest: preview.descriptorDigest,
          })
          .pipe(Effect.result);

        expect(result._tag).toBe("Failure");
        if (result._tag === "Failure") expect(result.failure.category).toBe("conflict");
        expect(yield* fs.exists(nodePath.join(skillDir, "1.0.0.zip"))).toBe(false);
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      );
    });

    it.effect("prepends new version to existing index", () => {
      const registryRoot = makeRegistryDir();
      const skillDir = nodePath.join(registryRoot, "extensions", "@test", "skills", "my-skill");
      const v1Archive = createTestZip("SKILL.md", "v1");
      const v2Archive = createTestZip("SKILL.md", "v2");

      return Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const v1Entry = makeVersionEntry({
          version: "1.0.0",
          integrity: sha512Integrity(v1Archive),
        });
        const v2Entry = makeVersionEntry({
          version: "2.0.0",
          integrity: sha512Integrity(v2Archive),
        });
        yield* fs.makeDirectory(skillDir, { recursive: true });
        yield* fs.writeFileString(
          nodePath.join(skillDir, "index.json"),
          JSON.stringify(makeIndex({ versions: [v1Entry] })),
        );
        yield* fs.writeFile(nodePath.join(skillDir, "1.0.0.zip"), v1Archive);

        const client = yield* makeLocalClient(registryRoot);
        yield* client.publishExtension(makePublishArgs(v2Archive, v2Entry, "2.0.0"));

        const indexContent = yield* fs.readFileString(nodePath.join(skillDir, "index.json"));
        const index: ExtensionIndex = JSON.parse(indexContent);
        expect(index.versions.map((version) => version.version)).toEqual(["2.0.0", "1.0.0"]);
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      );
    });

    it.effect("does not publish index metadata when the archive cannot be committed", () => {
      const registryRoot = makeRegistryDir();
      const skillDir = nodePath.join(registryRoot, "extensions", "@test", "skills", "my-skill");
      const v1Archive = createTestZip("SKILL.md", "v1");
      const v2Archive = createTestZip("SKILL.md", "v2");

      return Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const v1Integrity = sha512Integrity(v1Archive);
        const v1Entry = makeVersionEntry({ version: "1.0.0", integrity: v1Integrity });
        const v2Integrity = sha512Integrity(v2Archive);
        const v2Entry = makeVersionEntry({ version: "2.0.0", integrity: v2Integrity });

        yield* fs.makeDirectory(skillDir, { recursive: true });
        yield* fs.writeFileString(
          nodePath.join(skillDir, "index.json"),
          JSON.stringify(makeIndex({ versions: [v1Entry] })),
        );
        yield* fs.writeFile(nodePath.join(skillDir, "1.0.0.zip"), v1Archive);
        yield* fs.makeDirectory(nodePath.join(skillDir, "2.0.0.zip"));

        const client = yield* makeLocalClient(registryRoot);
        const result = yield* client
          .publishExtension(makePublishArgs(v2Archive, v2Entry, "2.0.0"))
          .pipe(Effect.result);

        expect(result._tag).toBe("Failure");
        const indexContent = yield* fs.readFileString(nodePath.join(skillDir, "index.json"));
        const index: ExtensionIndex = JSON.parse(indexContent);
        expect(index.versions.map((version) => version.version)).toEqual(["1.0.0"]);
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      );
    });

    it.effect("fails when same version but different integrity", () => {
      const registryRoot = makeRegistryDir();
      const archive1 = createTestZip("SKILL.md", "content1");
      const archive2 = createTestZip("SKILL.md", "content2");

      return Effect.gen(function* () {
        const integrity1 = sha512Integrity(archive1);
        const entry1 = makeVersionEntry({ integrity: integrity1 });
        const integrity2 = sha512Integrity(archive2);
        const entry2 = makeVersionEntry({ integrity: integrity2 });

        const client = yield* makeLocalClient(registryRoot);
        yield* client.publishExtension(makePublishArgs(archive1, entry1));

        const result = yield* client
          .publishExtension(makePublishArgs(archive2, entry2))
          .pipe(Effect.result);

        expect(result._tag).toBe("Failure");
        if (result._tag === "Failure") {
          expect(result.failure.category).toBe("conflict");
        }
      }).pipe(
        Effect.ensuring(
          Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
        ),
      );
    });
  });

  describe("LocalRegistryClient.discoverPackages", () => {
    it.effect(
      "both attestations use the same matching release behind withdrawn and incompatible releases",
      () => {
        const registryRoot = makeRegistryDir();
        const nextSkillDir = nodePath.join(
          registryRoot,
          "extensions",
          "@vercel",
          "skills",
          "nextjs",
        );

        return Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          yield* fs.makeDirectory(nextSkillDir, { recursive: true });
          yield* fs.writeFileString(
            nodePath.join(nextSkillDir, "index.json"),
            JSON.stringify(
              makeIndex({
                owner: "@vercel",
                name: "nextjs",
                description: "Next.js support",
                versions: [
                  {
                    ...makeVersionEntry({ version: "1.1.0" }),
                    yankedAt: DateTime.makeUnsafe("2025-01-02T00:00:00Z"),
                  },
                  makeVersionEntry({ version: "2.0.0" }),
                  makeVersionEntry({
                    version: "1.0.0",
                    packages: [companionPackage("pkg:npm/next")],
                  }),
                ],
              }),
            ),
          );

          const client = yield* makeLocalClient(registryRoot);
          const result = yield* client.discoverPackages({
            packages: [
              {
                purl: makeDetectedPackage("npm", "next"),
                version: "14.0.0",
                declaredExtensions: [
                  agentExtensionRecommendation({
                    ref: "@vercel/skills/nextjs",
                    versionRange: "^1.0.0",
                  }),
                ],
              },
            ],
          });

          expect(result.results).toHaveLength(1);
          expect(at(result.results, 0).extensions).toHaveLength(1);
          expect(at(at(result.results, 0).extensions, 0)).toMatchObject({
            official: true,
            extension: { resolution: { type: "registry", version: "1.0.0" } },
          });
          expect(at(at(result.results, 0).extensions, 0).attestedBy).toEqual([
            "package",
            "extension",
          ]);
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => rmSync(registryRoot, { recursive: true })).pipe(Effect.ignore),
          ),
        );
      },
    );
  });
});
