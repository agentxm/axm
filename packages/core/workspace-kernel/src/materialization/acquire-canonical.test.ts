import { NativePlatformTest } from "../locations/testing.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import type { LocalHookRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import type { RegistrySubagentRef } from "@agentxm/extension-model/unstable/extensions/refs/subagent";
import {
  AcquiredContent,
  canonicalMaterializationPaths,
  materializeRegistryPackageWithTreeIntegrity,
  recoverCanonicalDirectory,
  recoverCanonicalForInspection,
  sourceRefContentKey,
} from "../acquisition/index.js";
import { computeMaterializedTreeIntegrity, type LockEntry } from "../workspace-state/index.js";
import { NativeWriteAuthorityLive } from "../projection/live.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { WorkspaceReadTest } from "../workspace-state/testing.js";
import { exactVersion, extensionName, handle } from "../workspace-state/testing.js";
import { acquireCanonicalForRef } from "./acquire-canonical.js";

describe("canonical acquisition dispatch", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-acquire-canonical-"));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const refFor = (packageRoot: string): LocalHookRef => ({
    type: "hook",
    refType: "local",
    owner: handle("@acme"),
    name: extensionName("audit"),
    hook: { name: extensionName("audit") },
    source: { type: "local", path: packageRoot },
    location: pathToFileURL(packageRoot).href,
  });

  const run = <A, E, R>(effect: Effect.Effect<A, E, R>) => {
    const authority = NativeWriteAuthorityLive.pipe(
      Layer.provideMerge(
        Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
      ),
    );
    const services = Layer.merge(authority, RegistryTransportTest(FetchHttpClient.layer)).pipe(
      Layer.provideMerge(NativePlatformTest),
    );
    return effect.pipe(Effect.provide(services));
  };

  it.effect.each(["replacement", "unowned backup", "failed source", "self copy", "other destination"] as const)(
    "recovers the canonical directory when reuse cannot inspect its tree: %s",
    (mode) =>
      run(
        Effect.gen(function* () {
          const canonicalPath = path.join(root, "canonical");
          const { backupPath, stagingPath } = canonicalMaterializationPaths(canonicalPath);
          fs.mkdirSync(backupPath);
          fs.writeFileSync(path.join(backupPath, "hook.sh"), "prior");
          fs.mkdirSync(stagingPath);
          const source = mode === "self copy" ? canonicalPath : path.join(root, "source");
          if (source !== canonicalPath) {
            fs.mkdirSync(source);
            fs.writeFileSync(path.join(source, "hook.sh"), "replacement");
          }
          const ref = refFor(source);
          const target = mode === "other destination" ? path.join(root, "other") : canonicalPath;
          const port = yield* FileSystem.FileSystem;
          let backupProbes = 0;
          const prior = yield* computeMaterializedTreeIntegrity(backupPath);
          const acquire = acquireCanonicalForRef({
            ref,
            baseDir: root,
            canonicalPath,
            accepted: mode === "replacement" ? Option.some<LockEntry>({
              source: { type: "path", path: "source" },
              identity: { owner: ref.owner, name: ref.name },
              resolved: { tree: prior },
              treeIntegrity: prior,
            }) : Option.none(),
            force: true,
            external: { reuse: true, targetPath: target },
            copyFailure: { code: "validation", detail: () => "copy failed" },
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, {
              ...port,
              exists: (file) =>
                port.exists(file).pipe(
                  Effect.tap(() =>
                    Effect.sync(() => {
                      if (file === backupPath) backupProbes++;
                    }),
                  ),
                ),
            }),
          );
          if (mode === "unowned backup") {
            expect(yield* Effect.flip(acquire)).toMatchObject({
              _tag: "MaterializedTreeInvalid", category: "conflict", root: canonicalPath,
            });
          } else if (mode === "failed source") {
            const failure = yield* acquire.pipe(
              Effect.provideService(AcquiredContent, {
                requestedKeys: new Set([sourceRefContentKey(ref)]),
                filesByKey: new Map(),
                failuresByKey: new Map(),
              }),
              Effect.flip,
            );
            expect(failure._tag).toBe("PackageMaterializationFailed");
          } else {
            const published = yield* acquire;
            expect(published.packageRoot).toBe(target);
            expect(fs.readFileSync(path.join(target, "hook.sh"), "utf8")).toBe(
              mode === "self copy" ? "prior" : "replacement",
            );
          }
          expect(backupProbes).toBe(1);
          expect(fs.existsSync(backupPath)).toBe(false);
          expect(fs.existsSync(stagingPath)).toBe(false);
          if (mode !== "replacement")
            expect(fs.readFileSync(path.join(canonicalPath, "hook.sh"), "utf8")).toBe("prior");
        }),
      ),
  );

  it.effect("preserves a reused tree and the owner's validation failure without reacquiring", () =>
    run(
      Effect.gen(function* () {
        const source = path.join(root, "source");
        const canonicalPath = path.join(root, "canonical", "audit");
        fs.mkdirSync(source);
        fs.writeFileSync(path.join(source, "hook.sh"), "accepted content");
        const args = {
          ref: refFor(source),
          baseDir: root,
          canonicalPath,
          force: false,
          external: { reuse: true },
          copyFailure: { code: "validation", detail: () => "copy failed" },
        } as const;
        const initial = yield* acquireCanonicalForRef({ ...args, accepted: Option.none() });
        const accepted = Option.some<LockEntry>({
          source: { type: "path", path: "source" },
          identity: { owner: handle("@acme"), name: extensionName("audit") },
          resolved: { tree: initial.treeIntegrity },
          treeIntegrity: initial.treeIntegrity,
        });
        fs.writeFileSync(path.join(source, "hook.sh"), "replacement would pass validation");
        const refusal = { _tag: "OwnerValidationRefused", detail: "Unsupported package" } as const;
        const failure = yield* Effect.flip(
          acquireCanonicalForRef({
            ...args,
            accepted,
            validate: (directory) =>
              fs.readFileSync(path.join(directory, "hook.sh"), "utf8") === "accepted content"
                ? Effect.fail(refusal)
                : Effect.void,
          }),
        );
        expect(failure).toBe(refusal);
        expect(fs.readFileSync(path.join(canonicalPath, "hook.sh"), "utf8")).toBe(
          "accepted content",
        );
        expect(yield* computeMaterializedTreeIntegrity(canonicalPath)).toBe(initial.treeIntegrity);
      }),
    ),
  );
});

describe("canonical acquisition recovery", () => {
  let root: string;
  let workspaceRoot: string;
  let canonicalPath: string;
  let source: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-acquire-canonical-recovery-"));
    workspaceRoot = path.join(root, "workspace");
    canonicalPath = path.join(workspaceRoot, ".axm", "extensions", "@acme", "subagents", "review");
    source = path.join(root, "source");
    fs.mkdirSync(workspaceRoot);
    fs.mkdirSync(path.join(source, "src"), { recursive: true });
    fs.writeFileSync(path.join(source, "subagent.json"), "{}");
    fs.writeFileSync(path.join(source, "src", "review.md"), "Review the change.");
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const ref: RegistrySubagentRef = {
    type: "subagent",
    refType: "registry",
    subagent: { name: extensionName("review"), description: Option.none() },
    source: {
      type: "registry",
      name: "test",
      location: decodeRegistryEndpointSync("https://registry.example"),
      owner: Option.some(handle("@acme")),
    },
    owner: handle("@acme"),
    publisherBindingId: "binding-1",
    name: extensionName("review"),
    version: exactVersion("1.0.0"),
    integrity: Option.none(),
    packages: [],
  };
  /** The transition acquired the package before the lock: no Registry fetch runs. */
  const prepared = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.provideService(effect, AcquiredContent, {
      requestedKeys: new Set([sourceRefContentKey(ref)]),
      filesByKey: new Map([[sourceRefContentKey(ref), { directory: source }]]),
      failuresByKey: new Map(),
    });

  const run = <A, E, R>(effect: Effect.Effect<A, E, R>) => {
    const authority = NativeWriteAuthorityLive.pipe(
      Layer.provideMerge(
        Layer.merge(WorkspaceReadTest({ baseDir: workspaceRoot }), WorkspaceFileWriteLocksLive),
      ),
    );
    const services = Layer.merge(authority, RegistryTransportTest(FetchHttpClient.layer)).pipe(
      Layer.provideMerge(NativePlatformTest),
    );
    return effect.pipe(Effect.provide(services));
  };

  const materialize = (recovered: Parameters<typeof recoverCanonicalDirectory>[0]["recovered"]) =>
    materializeRegistryPackageWithTreeIntegrity({
      baseDir: workspaceRoot,
      destinationPath: canonicalPath,
      sourceLocation: ref.source.location,
      owner: ref.owner,
      type: "subagent",
      name: ref.name,
      version: ref.version,
      integrity: ref.integrity,
      publisherBindingId: ref.publisherBindingId,
      messages: { integrityMismatchDetail: "Fixture integrity" },
      recovered,
    }).pipe(prepared);

  it.effect.each(["uninstalled", "earlier version"] as const)(
    "a prepared Registry publication recovers once and a failed acquisition restores the interrupted tree: %s",
    (prior) =>
      run(
        Effect.gen(function* () {
          const port = yield* FileSystem.FileSystem;
          const { backupPath, stagingPath } = canonicalMaterializationPaths(canonicalPath);
          let backupProbes = 0;
          const acquire = acquireCanonicalForRef({
            ref,
            baseDir: workspaceRoot,
            canonicalPath,
            accepted:
              prior === "uninstalled"
                ? Option.none()
                : Option.some({
                    source: { type: "registry", url: ref.source.location },
                    identity: { owner: ref.owner, name: ref.name },
                    resolved: {
                      version: exactVersion("0.9.0"),
                      integrity: "sha512-prior",
                      publisherBindingId: ref.publisherBindingId,
                    },
                    treeIntegrity: yield* computeMaterializedTreeIntegrity(source),
                  }),
            force: false,
            copyFailure: { code: "internal", detail: (target) => `copy failed: ${target}` },
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, {
              ...port,
              exists: (target) =>
                port.exists(target).pipe(
                  Effect.tap(() =>
                    Effect.sync(() => {
                      if (target === backupPath) backupProbes++;
                    }),
                  ),
                ),
            }),
          );
          const published = yield* prepared(acquire);
          expect(backupProbes).toBe(1);
          expect(fs.readFileSync(path.join(published.packageRoot, "src/review.md"), "utf8")).toBe(
            "Review the change.",
          );

          fs.renameSync(canonicalPath, backupPath);
          fs.mkdirSync(stagingPath);
          const failure = yield* acquire.pipe(
            Effect.provideService(AcquiredContent, {
              requestedKeys: new Set([sourceRefContentKey(ref)]),
              filesByKey: new Map(),
              failuresByKey: new Map(),
            }),
            Effect.flip,
          );
          expect(failure).toMatchObject({
            _tag: "PackageMaterializationFailed",
            step: "prepare-staging",
          });
          expect(backupProbes).toBe(2);
          expect(fs.existsSync(backupPath)).toBe(false);
          expect(fs.existsSync(stagingPath)).toBe(false);
          expect(fs.readFileSync(path.join(canonicalPath, "src/review.md"), "utf8")).toBe(
            "Review the change.",
          );
        }),
      ),
  );

  it.effect(
    "a recovery witness cannot suppress a different filesystem's interrupted replacement",
    () =>
      run(
        Effect.gen(function* () {
          const port = yield* FileSystem.FileSystem;
          const recovery = yield* recoverCanonicalForInspection({
            baseDir: workspaceRoot,
            canonicalPath,
          });
          const { backupPath } = canonicalMaterializationPaths(canonicalPath);
          fs.mkdirSync(backupPath, { recursive: true });
          fs.writeFileSync(path.join(backupPath, "original"), "foreign port");
          let backupProbes = 0;
          yield* recoverCanonicalDirectory({
            baseDir: workspaceRoot,
            canonicalPath,
            recovered: recovery,
          }).pipe(
            Effect.provideService(FileSystem.FileSystem, {
              ...port,
              exists: (target) =>
                port.exists(target).pipe(
                  Effect.tap(() =>
                    Effect.sync(() => {
                      if (target === backupPath) backupProbes++;
                    }),
                  ),
                ),
            }),
          );
          expect(backupProbes).toBe(1);
          expect(fs.existsSync(backupPath)).toBe(false);
          expect(fs.readFileSync(path.join(canonicalPath, "original"), "utf8")).toBe(
            "foreign port",
          );
        }),
      ),
  );

  it.effect("restores a backup left by a failed swap at the replacement recovery", () =>
    run(
      Effect.gen(function* () {
        fs.mkdirSync(canonicalPath, { recursive: true });
        fs.writeFileSync(path.join(canonicalPath, "prior.md"), "prior");
        const recovery = yield* recoverCanonicalForInspection({
          baseDir: workspaceRoot,
          canonicalPath,
        });
        // A swap whose restore also failed leaves only the backup.
        const { backupPath } = canonicalMaterializationPaths(canonicalPath);
        fs.renameSync(canonicalPath, backupPath);

        // The pre-fetch recovery consumes the witness; the replacement must
        // still recover the backup before it stages.
        yield* materialize(recovery);

        expect(fs.existsSync(backupPath)).toBe(false);
        expect(fs.existsSync(path.join(canonicalPath, "prior.md"))).toBe(false);
        expect(fs.readFileSync(path.join(canonicalPath, "src", "review.md"), "utf8")).toBe(
          "Review the change.",
        );
      }),
    ),
  );

  it.effect("refuses an unsafe Registry canonical path after the reuse recovery", () =>
    run(
      Effect.gen(function* () {
        const unsafePath = path.join(root, "outside", "review");

        const failure = yield* acquireCanonicalForRef({
          ref,
          baseDir: workspaceRoot,
          canonicalPath: unsafePath,
          accepted: Option.none(),
          force: false,
          copyFailure: { code: "internal", detail: (target) => `copy failed: ${target}` },
        }).pipe(prepared, Effect.flip);

        expect(failure._tag).toBe("PathTraversalDetected");
        expect(fs.existsSync(unsafePath)).toBe(false);
      }),
    ),
  );
});
