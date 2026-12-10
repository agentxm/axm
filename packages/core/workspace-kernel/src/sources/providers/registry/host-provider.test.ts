/**
 * Registry archive integrity at the source host provider: content whose bytes
 * do not match the accepted integrity is refused before extraction.
 */

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import * as nodePath from "node:path";
import * as FileSystem from "effect/FileSystem";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Result from "effect/Result";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { NativePlatformTest } from "../../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../../settlement/live.js";
import { WorkspaceStateTest } from "../../../workspace-state/testing.js";
import { CurrentOperationUnit } from "../../../operations/index.js";
import { prepareWorkspaceRead } from "../../../workspace-state/index.js";
import { makePlanningPackageReader } from "./prepared-package.js";
import {
  readPackageForPlanning,
  SourceHostProviders,
  type SourceHostProvidersService,
} from "../../service.js";
import { SourceHostProvidersTest } from "../../testing.js";
import { RegistryContentAccess } from "./content-access.js";
import { RegistryClientFactoryTest, OfflineHttpClient } from "@agentxm/registry-client/testing";
import type * as Path from "effect/Path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type * as Scope from "effect/Scope";
import { describe, expect, it } from "@effect/vitest";

import {
  RegistryOperationFailed,
  RegistryAuthorityContext,
  RegistryClientFactory,
  VerifiedArchive,
  type RegistryClient,
} from "@agentxm/registry-client";
import {
  PUBLICATION_SET_CONTRACT,
  publicationSetDigest,
} from "@agentxm/registry-protocol/unstable/registry/publication-set";
import { type ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { RegistrySource } from "@agentxm/extension-model/unstable/sources/types";
import type { AxmSkillCandidateGate } from "../../axm-skill-gate.js";
import type { RegistryResolutionPolicy } from "../../registry-resolution-policy.js";
import { createLocalRegistrySourceHostProvider } from "./host-provider.js";
import { extensionName, exactVersion, handle, makeTestAxmSkillGate } from "../../test-helpers.js";
import { RegistryResolutionPolicyTest } from "../../testing.js";

const runEffect = <A, E>(
  effect: Effect.Effect<
    A,
    E,
    | FileSystem.FileSystem
    | Path.Path
    | AxmSkillCandidateGate
    | RegistryResolutionPolicy
    | Scope.Scope
  >,
) =>
  effect.pipe(
    Effect.scoped,
    Effect.provide(
      Layer.mergeAll(NodeServices.layer, makeTestAxmSkillGate(), RegistryResolutionPolicyTest),
    ),
  );

const sha512 = (data: Uint8Array): string =>
  `sha512-${createHash("sha512").update(data).digest("base64")}`;

const testSource: RegistrySource = {
  type: "registry",
  name: "agentxm",
  location: decodeRegistryEndpointSync("file:///tmp/test-registry"),
  owner: Option.none(),
};

/** A genuine archive, built independently of the production extraction path. */
const makeFetchArchive = (files: Readonly<Record<string, string>>): Uint8Array => {
  const root = mkdtempSync(nodePath.join(tmpdir(), "provider-fetch-archive-"));
  try {
    for (const [relative, content] of Object.entries(files)) {
      const target = nodePath.join(root, relative);
      mkdirSync(nodePath.dirname(target), { recursive: true });
      writeFileSync(target, content);
    }
    const archive = nodePath.join(root, "package.zip");
    execFileSync("zip", ["-q", archive, ...Object.keys(files)], { cwd: root, stdio: "pipe" });
    return readFileSync(archive);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const notImplemented = () =>
  Effect.fail(new RegistryOperationFailed({ category: "internal", detail: "not implemented" }));

/** A RegistryClient whose only working operation is the supplied package read. */
const packageClient = (
  getExtensionPackage: RegistryClient["getExtensionPackage"],
): RegistryClient => ({
  selectMany: () => Effect.die("Unexpected batch selection"),
  getExtensionsByScope: () => Effect.succeed({ extensions: [], indexes: [], total: 0 }),
  ownerExists: () => Effect.succeed({ exists: false }),
  getExtensionIndex: () => Effect.succeed(Option.none()),
  getExactExtensionVersion: () => Effect.succeed(Option.none()),
  withAccessibleContent: () => Effect.die("Unexpected content callback"),
  validateExtensionAccessBatch: () =>
    Effect.die("Unexpected exact-access validation in source-provider test"),
  getExtensionPackage,
  publishExtension: notImplemented,
  previewExtensionPublishes: (args) =>
    Effect.succeed({
      contract: PUBLICATION_SET_CONTRACT,
      publicationSetDigest: publicationSetDigest(args.candidates),
      status: "admitted",
      candidates: [],
      packs: [],
    }),
  getExtensionVisibility: notImplemented,
  updateExtensionVisibility: notImplemented,
  extensionExists: () => Effect.succeed({ exists: false }),
  discoverPackages: () => Effect.succeed({ results: [] }),
});

describe("Registry archive integrity", () => {
  const skillArchive = () =>
    makeFetchArchive({
      "skill.json": JSON.stringify({
        owner: "@test",
        type: "skill",
        name: "my-skill",
        version: "1.0.0",
      }),
      "src/SKILL.md": "---\nname: my-skill\ndescription: Review.\n---\n\n# Review\n",
    });
  const skillRef = (archive: Uint8Array): ExtensionRef => ({
    type: "skill",
    refType: "registry",
    publisherBindingId: "hbnd_test",
    skill: {
      name: extensionName("my-skill"),
      description: Option.none(),
      metadata: Option.none(),
    },
    source: testSource,
    owner: handle("@test"),
    name: extensionName("my-skill"),
    version: exactVersion("1.0.0"),
    integrity: Option.some(sha512(archive)),
    packages: [],
  });

  it.effect(
    "pinned planning inspections share one extraction, reauthorize independent exposure, and release with their caller",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const state = WorkspaceStateTest({
          projectRoot: decodeAbsolutePathSync(root),
          scope: "project",
          allowUninitialized: true,
        }).pipe(
          Layer.provide(WorkspaceFileWriteLocksLive),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: nodePath.join(root, "home") } }),
            ),
          ),
        );
        const original = skillRef(skillArchive());
        if (original.refType !== "registry")
          throw new Error("Fixture requires pinned Registry content");
        let generation = 0;
        let denied = false;
        let downloads = 0;
        let validations = 0;
        const folders: string[] = [];
        const client = packageClient(notImplemented);
        const transport = yield* RegistryClientFactory;
        const factory = RegistryClientFactory.of({
          ...transport,
          forEndpoint: () =>
            Effect.succeed({
              ...client,
              validateExtensionAccessBatch: (items) =>
                Effect.sync(() => {
                  expect(items).toHaveLength(1);
                  validations++;
                  return [
                    denied
                      ? Result.fail(
                          new RegistryOperationFailed({
                            category: "forbidden",
                            detail: "Withdrawn",
                          }),
                        )
                      : Result.succeed(undefined),
                  ];
                }),
            }),
          authorityContext: () =>
            Effect.sync(() => new RegistryAuthorityContext({ id: "reader", generation })),
        });
        const fetch: SourceHostProvidersService["fetch"] = (ref) =>
          Effect.gen(function* () {
            if (denied)
              return yield* new RegistryOperationFailed({
                category: "forbidden",
                detail: "Withdrawn",
              });
            const directory = yield* fs.makeTempDirectoryScoped();
            yield* fs.writeFileString(
              nodePath.join(directory, "selection.txt"),
              ref.name + "/" + generation,
            );
            folders.push(directory);
            downloads++;
            return { directory };
          }).pipe(
            Effect.mapError((cause) =>
              cause instanceof RegistryOperationFailed
                ? cause
                : new RegistryOperationFailed({
                    category: "internal",
                    detail: "Fixture staging failed",
                    cause,
                  }),
            ),
          );
        const source = SourceHostProvidersTest({
          fetch,
          inspectRegistry: makePlanningPackageReader(factory, fetch),
        });
        yield* Effect.scoped(
          Effect.gen(function* () {
            const providers = yield* SourceHostProviders;
            const read = (ref: ExtensionRef = original) => readPackageForPlanning(providers, ref);
            const external = prepareWorkspaceRead("live-source", read());
            yield* prepareWorkspaceRead(
              "observations",
              Effect.gen(function* () {
                const [first, next] = yield* Effect.all(
                  [Effect.scoped(read()), Effect.scoped(read())],
                  { concurrency: 2 },
                );
                expect(next).toBe(first);
                expect(yield* fs.readFileString(nodePath.join(first, "selection.txt"))).toBe(
                  original.name + "/0",
                );
                expect([downloads, validations]).toEqual([1, 0]);
                expect(yield* external).toBe(first);
                expect([downloads, validations]).toEqual([1, 1]);
                denied = true;
                expect((yield* external.pipe(Effect.flip))._tag).toBe("RegistryOperationFailed");
                expect([downloads, validations]).toEqual([1, 2]);
                denied = false;
                generation++;
                expect(yield* external).not.toBe(first);
                expect([downloads, validations]).toEqual([2, 2]);
                expect(yield* read({ ...original, publisherBindingId: "hbnd_rotated" })).not.toBe(
                  first,
                );
                expect(yield* read({ ...original, integrity: Option.none() })).not.toBe(first);
                expect(
                  yield* read().pipe(
                    Effect.provideService(RegistryContentAccess, {
                      read: () => Effect.die("Fixture provider fetches through its physical read"),
                    }),
                  ),
                ).not.toBe(first);
                expect(downloads).toBe(5);
              }),
            );
            expect(yield* fs.exists(folders[0] ?? "")).toBe(true);
            yield* prepareWorkspaceRead("observations", read());
            expect(downloads).toBe(6);
            const visible = (unitId: string) =>
              Effect.scoped(read().pipe(Effect.provideService(CurrentOperationUnit, { unitId })));
            yield* prepareWorkspaceRead(
              "observations",
              Effect.gen(function* () {
                const offered = yield* visible("collect");
                const distinct = yield* visible("second progress receiver");
                expect(distinct).not.toBe(offered);
                expect(yield* fs.exists(distinct)).toBe(false);
                expect(yield* external).toBe(offered);
                expect(yield* fs.exists(offered)).toBe(true);
                expect([downloads, validations]).toEqual([8, 3]);
              }),
            );
          }).pipe(Effect.provide(Layer.merge(state, source))),
        );
        for (const directory of folders) expect(yield* fs.exists(directory)).toBe(false);
      }).pipe(
        Effect.scoped,
        Effect.provide(
          Layer.provideMerge(RegistryClientFactoryTest(OfflineHttpClient), NativePlatformTest),
        ),
      ),
  );

  it.effect("refuses changed bytes the client supplies without evidence", () => {
    const original = skillArchive();
    const changed = makeFetchArchive({ "src/SKILL.md": "Changed download guidance.\n" });
    const provider = createLocalRegistrySourceHostProvider(
      packageClient(() => Effect.succeed({ archive: changed })),
    );
    return runEffect(
      Effect.gen(function* () {
        const failure = yield* provider.fetch(testSource, skillRef(original)).pipe(Effect.flip);
        expect(failure).toMatchObject({
          detail: "Integrity mismatch for skill:my-skill@1.0.0",
        });
      }),
    );
  });

  it.effect("still refuses changed bytes whose evidence covers a different buffer", () => {
    const original = skillArchive();
    const changed = makeFetchArchive({ "src/SKILL.md": "Changed download guidance.\n" });
    return runEffect(
      Effect.gen(function* () {
        const verified = Option.getOrThrow(
          yield* VerifiedArchive.check(original, sha512(original)),
        );
        const provider = createLocalRegistrySourceHostProvider(
          packageClient(() => Effect.succeed({ archive: changed, verified })),
        );
        const failure = yield* provider.fetch(testSource, skillRef(original)).pipe(Effect.flip);
        expect(failure).toMatchObject({
          detail: "Integrity mismatch for skill:my-skill@1.0.0",
        });
      }),
    );
  });
});
