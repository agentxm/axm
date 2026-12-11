import { makeSelectedSourceHash } from "./rendered-files.js";
import { observeHookConfigurationHash } from "../observed/hooks/evidence.js";
import { createHash, Hash } from "node:crypto";
import {
  computeMaterializedTreeDigests,
  computeMaterializedTreeIntegrityReading,
  computeMaterializedTreeIntegrity,
} from "./materialized-tree.js";
import { computePackageContentHash, observePackageContentHash } from "./package-hash.js";
import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { vi } from "vitest";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { observeWorkspaceExtensionManifest } from "./extension-manifest.js";
import { expect, layer } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as FileSystem from "effect/FileSystem";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceStateTest } from "../testing.js";
import { inspectWorkspaceKnowledgePackage } from "./knowledge-inspection.js";
import {
  workspaceQuery,
  workspaceContentQuery,
  verifyWorkspaceRead,
  withLiveWorkspaceObservations,
} from "./workspace-operations.js";
import { acceptedCanonicalObservation } from "./accepted-canonical-ref.js";
import { resolveWorkspaceExtensionRef } from "./configured-entry-resolution/workspace-ref.js";
import { WorkspaceLocation } from "./location.js";

/** A workspace with one complete Knowledge package. */
const makeWorkspace = Effect.gen(function* () {
  const root = nodeFs.realpathSync(
    nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-knowledge-phase-")),
  );
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => nodeFs.rmSync(root, { recursive: true, force: true })),
  );
  const bundle = nodePath.join(root, "knowledge", "platform");
  nodeFs.mkdirSync(nodePath.join(bundle, "src"), { recursive: true });
  nodeFs.writeFileSync(
    nodePath.join(bundle, "knowledge.json"),
    JSON.stringify({
      owner: "@acme",
      type: "knowledge",
      name: "platform",
      version: "1.0.0",
      description: "Platform guidance",
      format: { name: "okf", version: "0.2" },
      bundleRoot: "src",
    }),
  );
  nodeFs.writeFileSync(
    nodePath.join(bundle, "src", "index.md"),
    '---\nokf_version: "0.2"\n---\n# Platform\n',
  );
  const state = WorkspaceStateTest({
    projectRoot: decodeAbsolutePathSync(root),
    scope: "project",
    allowUninitialized: true,
  }).pipe(
    Layer.provide(WorkspaceFileWriteLocksLive),
    Layer.provide(
      ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${root}/home` } })),
    ),
  );
  return { bundle, state };
});

layer(NativePlatformTest, { excludeTestServices: true })(
  "Package content observations in a read phase",
  (it) => {
    it.effect(
      "equivalent Hook configuration hashes one byte stream and an edited value hashes a new stream",
      () =>
        Effect.gen(function* () {
          const { state } = yield* makeWorkspace;
          const original = { mode: "check", target: "src" };
          const other = { target: "src", mode: "check" };
          const expected = createHash("sha256")
            .update('[["mode","check"],["target","src"]]')
            .digest("hex");
          const source = (values: typeof original) =>
            JSON.stringify(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)));
          const spy = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (p) => Effect.sync(() => p.mockRestore()),
          );
          const framed = (values: typeof original) =>
            spy.mock.calls.filter(([bytes]) => bytes === source(values)).length;
          yield* workspaceQuery(
            Effect.gen(function* () {
              expect(
                yield* Effect.all(
                  [observeHookConfigurationHash(original), observeHookConfigurationHash(other)],
                  { concurrency: 2 },
                ),
              ).toEqual([expected, expected]);
              expect(framed(original)).toBe(1);
              other.mode = "apply";
              expect(yield* observeHookConfigurationHash(other)).not.toBe(expected);
              expect(framed(other)).toBe(1);
            }),
          ).pipe(Effect.provide(state));
        }).pipe(Effect.scoped),
    );

    it.effect(
      "Hook review keeps the current and proposed values for each package until its input changes",
      () =>
        Effect.gen(function* () {
          const { state, bundle } = yield* makeWorkspace;
          const stored = { message: "stored hook" };
          const proposed = { message: "proposed hook" };
          const spy = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (s) => Effect.sync(() => s.mockRestore()),
          );
          const count = (s: string) =>
            spy.mock.calls.filter(([part]) => part === JSON.stringify([["message", s]])).length;
          yield* Effect.gen(function* () {
            const read = () => observeHookConfigurationHash(proposed, bundle, "proposed");
            const first = yield* workspaceQuery(read());
            // A proposal persisted unchanged has the same digest. Each independently
            // selected value continues to belong to its proposed or configured reader.
            expect(yield* verifyWorkspaceRead(observeHookConfigurationHash(proposed, bundle))).toBe(
              first,
            );
            expect(count(proposed.message)).toBe(1);
            const actual = yield* verifyWorkspaceRead(observeHookConfigurationHash(stored, bundle));
            expect(actual).not.toBe(first);
            expect(yield* withLiveWorkspaceObservations(read())).toBe(first);
            expect(count(proposed.message)).toBe(1);
            expect(count(stored.message)).toBe(1);
            proposed.message = "updated proposal";
            expect(yield* verifyWorkspaceRead(read())).not.toBe(first);
            expect(count(proposed.message)).toBe(1);
            // Neither reader selects the original proposal now. A fresh phase
            // that selects it again must calculate it again.
            proposed.message = "proposed hook";
            expect(yield* verifyWorkspaceRead(read())).toBe(first);
            expect(count(proposed.message)).toBe(2);
          }).pipe(Effect.provide(state));
        }).pipe(Effect.scoped),
    );

    it.effect(
      "a new physical decision reuses only its matching semantic input and another workspace owns its own digest",
      () =>
        Effect.gen(function* () {
          const one = yield* makeWorkspace;
          const two = yield* makeWorkspace;
          const file = nodePath.join(one.bundle, "input.json");
          const first = '["unique","first"]',
            next = '["unique","later"]';
          nodeFs.writeFileSync(file, first);
          const fs = yield* FileSystem.FileSystem;
          const reads: string[] = [];
          const counted = FileSystem.make({
            ...fs,
            readFile: (f) =>
              Effect.suspend(() => {
                if (f === file) reads.push(f);
                return fs.readFile(f);
              }),
          });
          const spy = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (s) =>
              Effect.sync(() => {
                s.mockRestore();
              }),
          );
          const digest = makeSelectedSourceHash("axm.hash.desired-state");
          const demand = Effect.gen(function* () {
            const live = yield* FileSystem.FileSystem;
            const raw = yield* live.readFileString(file);
            return yield* digest(raw);
          });
          yield* Effect.gen(function* () {
            const result = yield* workspaceQuery(demand);
            expect(yield* verifyWorkspaceRead(demand)).toBe(result);
            expect(yield* withLiveWorkspaceObservations(demand)).toBe(result);
            expect(spy.mock.calls.filter(([value]) => value === first)).toHaveLength(1);
            nodeFs.writeFileSync(file, next);
            expect(yield* verifyWorkspaceRead(demand)).not.toBe(result);
            expect(spy.mock.calls.filter(([value]) => value === next)).toHaveLength(1);
            expect(reads).toHaveLength(4);
          }).pipe(Effect.provide(one.state), Effect.provideService(FileSystem.FileSystem, counted));
          yield* workspaceQuery(demand).pipe(
            Effect.provide(two.state),
            Effect.provideService(FileSystem.FileSystem, counted),
          );
          expect(spy.mock.calls.filter(([value]) => value === next)).toHaveLength(2);
          expect(reads).toHaveLength(5);
        }).pipe(Effect.scoped),
    );
    it.effect(
      "a typed directory listing supplies names while names alone leave entry types unread",
      () =>
        Effect.gen(function* () {
          const { state, bundle } = yield* makeWorkspace;
          const fs = yield* FileSystem.FileSystem;
          const calls: Array<string> = [];
          const counted = FileSystem.make({
            ...fs,
            readDirectoryEntries: (target) =>
              Effect.suspend(() => {
                if (target === bundle) calls.push("entries");
                return fs.readDirectoryEntries(target);
              }),
            readDirectory: (target, options) =>
              Effect.suspend(() => {
                if (target === bundle) calls.push(options?.recursive ? "recursive" : "names");
                return fs.readDirectory(target, options);
              }),
          });
          const run = (typed: boolean) =>
            workspaceQuery(
              Effect.gen(function* () {
                const port = yield* FileSystem.FileSystem;
                if (typed)
                  expect(
                    (yield* port.readDirectoryEntries(bundle)).map((entry) => entry.name),
                  ).toContain("src");
                return yield* port.readDirectory(bundle);
              }),
            ).pipe(Effect.provideService(FileSystem.FileSystem, counted), Effect.provide(state));
          expect([...(yield* run(true))].sort()).toEqual(["knowledge.json", "src"]);
          expect(calls).toEqual(["entries"]);
          nodeFs.writeFileSync(nodePath.join(bundle, "new.md"), "new");
          expect([...(yield* run(false))].sort()).toEqual(["knowledge.json", "new.md", "src"]);
          expect(calls).toEqual(["entries", "names"]);
        }).pipe(Effect.scoped),
    );

    it.effect(
      "independent package admissions reread files and share only the unchanged advisory framing result",
      () =>
        Effect.gen(function* () {
          const { state, bundle } = yield* makeWorkspace;
          const file = nodePath.join(bundle, "src", "index.md");
          const fs = yield* FileSystem.FileSystem;
          let reads = 0;
          const counted = FileSystem.make({
            ...fs,
            readFile: (target) =>
              Effect.suspend(() => {
                if (target === file) reads++;
                return fs.readFile(target);
              }),
          });
          const expected = yield* computePackageContentHash(bundle);
          const spy = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (value) => Effect.sync(() => value.mockRestore()),
          );
          const outerFrames = () =>
            spy.mock.calls.filter(
              ([input]) => typeof input === "string" && /^[a-f0-9]{64}$/u.test(input),
            );
          yield* Effect.gen(function* () {
            expect(yield* workspaceQuery(observePackageContentHash(bundle))).toBe(expected);
            const originalReads = reads;
            expect(originalReads).toBeGreaterThan(0);
            const confirmed = yield* verifyWorkspaceRead(computeMaterializedTreeDigests(bundle));
            expect(confirmed.contentHash).toBe(expected);
            expect(reads).toBeGreaterThan(originalReads);
            expect(outerFrames()).toHaveLength(1);
            const advisoryUpdates = () =>
              spy.mock.calls.filter(([input]) => input === "src/index.md").length;
            const oldFrames = advisoryUpdates(),
              verifiedReads = reads;
            const repeated = yield* verifyWorkspaceRead(computeMaterializedTreeDigests(bundle));
            expect(repeated).toEqual(confirmed);
            expect(reads).toBeGreaterThan(verifiedReads);
            expect(advisoryUpdates()).toBe(oldFrames);
            nodeFs.writeFileSync(file, "changed selected body");
            const changed = yield* verifyWorkspaceRead(computeMaterializedTreeDigests(bundle));
            expect(advisoryUpdates()).toBe(oldFrames + 1);
            expect(changed.contentHash).not.toBe(expected);
            expect(changed.treeIntegrity).not.toBe(confirmed.treeIntegrity);
            expect(outerFrames()).toHaveLength(2);
          }).pipe(Effect.provide(state), Effect.provideService(FileSystem.FileSystem, counted));
        }).pipe(Effect.scoped),
    );

    it.effect(
      "a confirmed tree reselects all entries and frames only a changed file, mode, name or link selection",
      () =>
        Effect.gen(function* () {
          const { bundle, state } = yield* makeWorkspace;
          const body = nodePath.join(bundle, "src", "index.md");
          const alternate = nodePath.join(bundle, "src", "other.md");
          const link = nodePath.join(bundle, "entry.md");
          nodeFs.writeFileSync(alternate, "shared target");
          nodeFs.symlinkSync("src/index.md", link);
          const fs = yield* FileSystem.FileSystem;
          let listings = 0;
          const counted = FileSystem.make({
            ...fs,
            readDirectory: (file, options) =>
              Effect.suspend(() => {
                if (file === bundle) listings++;
                return fs.readDirectory(file, options);
              }),
          });
          const spy = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (value) => Effect.sync(() => value.mockRestore()),
          );
          const frames = () =>
            spy.mock.calls.filter(
              ([arg]) => Buffer.isBuffer(arg) && arg.toString() === "agentxm-materialized-tree",
            ).length;
          const digest = computeMaterializedTreeIntegrity(bundle);
          const verify = workspaceContentQuery("revalidate")(digest);
          yield* workspaceQuery(
            Effect.gen(function* () {
              let prior = yield* workspaceContentQuery("capture")(digest);
              const captured = listings;
              expect(frames()).toBe(1);
              expect(yield* verify).toBe(prior);
              expect(listings).toBeGreaterThan(captured);
              expect(frames()).toBe(1);
              const previous = nodeFs.statSync(body);
              const original = nodeFs.readFileSync(body, "utf8");
              for (const change of [
                () => {
                  nodeFs.writeFileSync(body, "x".repeat(original.length));
                  nodeFs.utimesSync(body, previous.atime, previous.mtime);
                },
                () => nodeFs.chmodSync(body, previous.mode ^ 0o100),
                () => nodeFs.mkdirSync(nodePath.join(bundle, "empty")),
                () => {
                  nodeFs.unlinkSync(link);
                  nodeFs.symlinkSync("src/other.md", link);
                },
              ]) {
                const before = frames();
                change();
                const current = yield* verify;
                expect(current).not.toBe(prior);
                expect(frames()).toBe(before + 1);
                prior = current;
              }
            }),
          ).pipe(
            Effect.provide(state.pipe(Layer.provideMerge(NativeReadableFileVersionsTest))),
            Effect.provideService(FileSystem.FileSystem, counted),
          );
        }).pipe(Effect.scoped),
    );

    it.effect(
      "independent strict and advisory readers frame the package once in either order",
      () =>
        Effect.gen(function* () {
          const { bundle, state } = yield* makeWorkspace;
          const file = nodePath.join(bundle, "src", "index.md");
          const expected = yield* computePackageContentHash(bundle);
          const spy = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
            (value) => Effect.sync(() => value.mockRestore()),
          );
          // The advisory grammar frames this relative path as a string; strict integrity frames bytes.
          const frames = () => spy.mock.calls.filter(([part]) => part === "src/index.md").length;
          for (const strictFirst of [true, false]) {
            spy.mockClear();
            yield* workspaceQuery(
              Effect.gen(function* () {
                if (strictFirst) {
                  expect((yield* computeMaterializedTreeDigests(bundle)).contentHash).toBe(
                    expected,
                  );
                  expect(yield* observePackageContentHash(bundle)).toBe(expected);
                } else {
                  expect(yield* observePackageContentHash(bundle)).toBe(expected);
                  expect((yield* computeMaterializedTreeDigests(bundle)).contentHash).toBe(
                    expected,
                  );
                }
              }),
            ).pipe(Effect.provide(state));
            expect(frames()).toBe(1);
          }
          spy.mockClear();
          const retained = yield* workspaceQuery(
            computeMaterializedTreeIntegrityReading(bundle, "package-content"),
          ).pipe(Effect.provide(state));
          expect(frames()).toBe(0);
          nodeFs.writeFileSync(file, "changed");
          yield* workspaceQuery(
            Effect.gen(function* () {
              expect(
                yield* Option.getOrThrow(Option.fromUndefinedOr(retained.read.contentHash)),
              ).toBe(expected);
              expect(yield* observePackageContentHash(bundle)).not.toBe(expected);
            }),
          ).pipe(Effect.provide(state));
          expect(frames()).toBe(2);
          nodeFs.symlinkSync("../../outside", nodePath.join(bundle, "escape"));
          yield* workspaceQuery(
            Effect.gen(function* () {
              yield* observePackageContentHash(bundle);
              expect(
                (yield* computeMaterializedTreeDigests(bundle).pipe(Effect.flip)).reason,
              ).toContain("unsafe symlink");
            }),
          ).pipe(Effect.provide(state));
        }).pipe(Effect.scoped),
    );

    it.effect(
      "owner fallback and strict validation share syntax but keep their own identity decisions",
      () =>
        Effect.gen(function* () {
          const { bundle, state } = yield* makeWorkspace;
          const manifest = nodePath.join(bundle, "skill.json");
          const document = { type: "skill", name: "review", version: "1.0.0" };
          const text = JSON.stringify(document);
          nodeFs.writeFileSync(manifest, text);
          const parse = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(JSON, "parse")),
            (spy) => Effect.sync(() => spy.mockRestore()),
          );
          const parses = (input: string) =>
            parse.mock.calls.filter(([source]) => source === input).length;
          yield* workspaceQuery(
            Effect.gen(function* () {
              const [left, right] = yield* Effect.all(
                ["@acme", "@other"].map((owner) =>
                  observeWorkspaceExtensionManifest(bundle, "skill", {
                    defaultOwner: decodeHandleSync(owner),
                  }),
                ),
                { concurrency: 2 },
              );
              expect(left?.identity.owner).toBe("@acme");
              expect(right?.identity.owner).toBe("@other");
              expect(left?.parsedSource?.raw).toEqual(document);
              expect(
                (yield* observeWorkspaceExtensionManifest(bundle, "skill").pipe(Effect.flip)).code,
              ).toBe("manifest_schema_invalid");
              expect(parses(text)).toBe(1);
            }),
          ).pipe(Effect.provide(state));
          const changed = JSON.stringify({ ...document, owner: "@declared" });
          nodeFs.writeFileSync(manifest, changed);
          const result = yield* workspaceQuery(
            observeWorkspaceExtensionManifest(bundle, "skill"),
          ).pipe(Effect.provide(state));
          expect(result.identity.owner).toBe("@declared");
          expect(parses(changed)).toBe(1);
        }).pipe(Effect.scoped),
    );
    it.effect(
      "canonical health and authored reference resolution share the same manifest parse and keep their respective decisions",
      () =>
        Effect.gen(function* () {
          const { bundle, state } = yield* makeWorkspace;
          const root = nodePath.dirname(nodePath.dirname(bundle));
          nodeFs.writeFileSync(
            nodePath.join(root, "axm.json"),
            JSON.stringify({ owner: "@acme", knowledge: { platform: { source: "workspace" } } }),
          );
          const file = nodePath.join(bundle, "knowledge.json");
          const source = nodeFs.readFileSync(file, "utf8");
          const parse = yield* Effect.acquireRelease(
            Effect.sync(() => vi.spyOn(JSON, "parse")),
            (spy) => Effect.sync(() => spy.mockRestore()),
          );
          const parses = (input: string) =>
            parse.mock.calls.filter(([text]) => text === input).length;
          yield* workspaceQuery(
            Effect.gen(function* () {
              const location = yield* WorkspaceLocation;
              const layout = yield* Ref.get(location.layout);
              const health = acceptedCanonicalObservation({ type: "knowledge", name: "platform" });
              const resolve = resolveWorkspaceExtensionRef({
                settingsName: "platform",
                source: "workspace",
                expectedType: "knowledge",
                scope: "project",
                layout,
              });
              const [observed, ref] = yield* Effect.all([health, resolve], { concurrency: 2 });
              expect(Option.getOrUndefined(observed)?.observation.status).toBe("usable");
              expect(ref).toMatchObject({ owner: "@acme", name: "platform", version: "1.0.0" });
              expect(parses(source)).toBe(1);
              const invalid =
                '{"owner":"@acme","type":"knowledge","name":"platform","version":false}';
              nodeFs.writeFileSync(file, invalid);
              yield* verifyWorkspaceRead(
                Effect.gen(function* () {
                  expect(Option.getOrUndefined(yield* health)?.observation.status).toBe("corrupt");
                  const failed = yield* resolve.pipe(Effect.flip);
                  expect(failed._tag).toBe("WorkspaceSourceInvalid");
                  expect(parses(invalid)).toBe(1);
                }),
              );
            }),
          ).pipe(Effect.provide(state));
        }).pipe(Effect.scoped),
    );
    it.effect("inspect live content for a consumer retained past its phase", () =>
      Effect.gen(function* () {
        const { bundle, state } = yield* makeWorkspace;
        const fs = yield* FileSystem.FileSystem;
        const directory = nodePath.join(bundle, "src");
        let walks = 0;
        const counted = FileSystem.make({
          ...fs,
          readDirectory: (...args) =>
            Effect.suspend(() => {
              if (args[0] === directory) walks++;
              return fs.readDirectory(...args);
            }),
        });
        const inspect = inspectWorkspaceKnowledgePackage(bundle);
        const retained = yield* workspaceQuery(
          Effect.gen(function* () {
            const first = yield* inspect;
            const second = yield* inspectWorkspaceKnowledgePackage(bundle, {
              manifest: { ...first.manifest, description: "" },
            });
            expect(
              first.inspection.diagnostics.some(
                (item) => item.code === "missing-manifest-description",
              ),
            ).toBe(false);
            expect(
              second.inspection.diagnostics.some(
                (item) => item.code === "missing-manifest-description",
              ),
            ).toBe(true);
            expect(walks).toBe(1);
            return { inspect };
          }),
        ).pipe(Effect.provideService(FileSystem.FileSystem, counted), Effect.provide(state));
        const read = yield* retained.inspect.pipe(
          Effect.provideService(FileSystem.FileSystem, counted),
        );
        expect(read.name).toBe("platform");
        expect(walks).toBe(2);
      }).pipe(Effect.scoped),
    );

    it.effect("rerun an inspection whose first consumer was interrupted", () =>
      Effect.gen(function* () {
        const { bundle, state } = yield* makeWorkspace;
        const started = yield* Deferred.make<void>();
        const fs = yield* FileSystem.FileSystem;
        let walks = 0;
        const counted = FileSystem.make({
          ...fs,
          readDirectory: (...args) =>
            Effect.gen(function* () {
              if (args[0] === nodePath.join(bundle, "src") && ++walks === 1) {
                yield* Deferred.succeed(started, undefined);
                return yield* Effect.never;
              }
              return yield* fs.readDirectory(...args);
            }),
        });
        const second = yield* workspaceQuery(
          Effect.gen(function* () {
            const first = yield* Effect.forkChild(inspectWorkspaceKnowledgePackage(bundle));
            yield* Deferred.await(started);
            const interrupted = yield* Fiber.interrupt(first).pipe(
              Effect.andThen(Fiber.await(first)),
            );
            expect(Exit.hasInterrupts(interrupted)).toBe(true);
            return yield* inspectWorkspaceKnowledgePackage(bundle);
          }),
        ).pipe(Effect.provideService(FileSystem.FileSystem, counted), Effect.provide(state));
        expect(walks).toBe(2);
        expect(second.name).toBe("platform");
      }).pipe(Effect.scoped),
    );
  },
);
