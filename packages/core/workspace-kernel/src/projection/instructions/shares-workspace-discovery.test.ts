import { Hash } from "node:crypto";
import { vi } from "vitest";
import { expect, it } from "@effect/vitest";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import {
  AcceptedResolutionWriter,
  LockfileReader,
  SettingsReader,
  makeWorkspaceObservationPrerequisite,
  prepareWorkspaceRead,
  verifyWorkspaceRead,
  workspaceQuery,
} from "../../workspace-state/index.js";
import { ManagedOutputRowsTest, WorkspaceStateTest } from "../../workspace-state/testing.js";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import { reconcileInstructions } from "./reconciliation.js";
import { observeInstructionProjection, probeSymlinkSupport } from "./instructions.js";

it.effect(
  "implicit capability demand shares one tree across concurrent projections and later readers until mutation or independent verification",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const recorder = yield* FileSystemRecorder;
        const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const child = path.join(root, "discoverable");
        yield* host.makeDirectory(child);
        yield* host.writeFileString(
          path.join(root, "axm.json"),
          JSON.stringify({ agents: ["claude-code"] }),
        );
        yield* host.writeFileString(path.join(root, "axm.lock"), "version = 1\n");
        yield* host.writeFileString(path.join(root, "AGENTS.md"), "# Root\n");
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }).pipe(
          Layer.provide(WorkspaceFileWriteLocksLive),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
            ),
          ),
        );
        const inspect = (agent: string, symlinkSupported?: boolean) =>
          observeInstructionProjection({
            workspaceRoot: root,
            scope: "project",
            configuredAgents: [agent],
            config: { fileName: "AGENTS.md", gitignoreAliases: false },
            rows: new Map(),
            ...(symlinkSupported === undefined ? {} : { symlinkSupported }),
          });
        const counts = () => ({
          walks: recorder.calls({ path: child, method: "readDirectoryEntries" }).length,
          probes: recorder
            .calls({ method: "symlink" })
            .filter(
              ({ path: spelling, toPath: link }) =>
                link !== undefined &&
                path.dirname(link) === root &&
                path.basename(link).startsWith(".axm-instructions-symlink-probe-") &&
                path.basename(link, ".link") + ".target" === spelling,
            ).length,
        });
        recorder.reset();
        yield* workspaceQuery(
          Effect.gen(function* () {
            const parent = yield* FileSystem.FileSystem;
            const locks = yield* LockfileReader;
            const settings = yield* SettingsReader;
            expect(counts()).toEqual({ walks: 0, probes: 0 });
            const [claude, codex] = yield* Effect.all([inspect("claude-code"), inspect("codex")], {
              concurrency: 2,
            });
            expect(claude.status.roots).toEqual([root]);
            expect(codex.status.roots).toEqual([root]);
            expect(counts()).toEqual({ walks: 1, probes: 1 });
            expect((yield* inspect("claude-code")).status.items).toEqual(claude.status.items);
            expect(yield* parent.readDirectoryEntries(child)).toEqual([]);
            for (const name of ["axm.json", "axm.lock"]) {
              const before = recorder.calls({
                path: path.join(root, name),
                method: "readFile",
              }).length;
              for (let demand = 0; demand < 2; demand++) {
                if (name === "axm.json")
                  expect(yield* settings.configuredAgents).toEqual(["claude-code"]);
                else expect((yield* locks.lockfile).lockfileVersion).toBe(1);
              }
              expect(
                recorder.calls({ path: path.join(root, name), method: "readFile" }).length - before,
              ).toBe(1);
            }
            expect(counts()).toEqual({ walks: 1, probes: 1 });

            yield* parent.writeFileString(path.join(child, "AGENTS.md"), "# Nested\n");
            expect((yield* inspect("claude-code")).status.roots).toEqual([root, child]);
            expect((yield* parent.readDirectoryEntries(child)).map(({ name }) => name)).toEqual([
              "AGENTS.md",
            ]);
            expect(counts()).toEqual({ walks: 2, probes: 2 });
            expect((yield* verifyWorkspaceRead(inspect("claude-code"))).status.roots).toEqual([
              root,
              child,
            ]);
            expect(counts()).toEqual({ walks: 3, probes: 3 });
          }),
        ).pipe(Effect.provide(state));

        // A caller can supply filesystem capability measured for its selected view.
        yield* workspaceQuery(inspect("claude-code", false)).pipe(Effect.provide(state));
        expect(counts()).toEqual({ walks: 4, probes: 3 });
        yield* prepareWorkspaceRead(
          Effect.all([inspect("claude-code"), inspect("codex")]),
          "documents",
        ).pipe(Effect.provide(state));
        expect(counts()).toEqual({ walks: 6, probes: 5 });

        // A cancelled waiter does not cancel another caller's prerequisite.
        // An abandoned prerequisite can be started again before scratch allocation.
        for (const abandon of [false, true]) {
          const entered = yield* Deferred.make<void>();
          const release = yield* Deferred.make<void>();
          let attempts = 0;
          const acquire = Effect.gen(function* () {
            attempts++;
            yield* Deferred.succeed(entered, undefined);
            yield* Deferred.await(release);
            return yield* probeSymlinkSupport(root);
          });
          const prerequisite = makeWorkspaceObservationPrerequisite<boolean, never>();
          const observe = (agent: string) =>
            prerequisite(root, acquire, (supported) => inspect(agent, supported));
          yield* workspaceQuery(
            Effect.gen(function* () {
              const first = yield* Effect.forkChild(observe("claude-code"), {
                startImmediately: true,
              });
              yield* Deferred.await(entered);
              const second = yield* Effect.forkChild(observe("codex"), { startImmediately: true });
              yield* Fiber.interrupt(first);
              if (abandon) yield* Fiber.interrupt(second);
              yield* Deferred.succeed(release, undefined);
              const answer = yield* abandon ? observe("codex") : Fiber.join(second);
              expect(answer.status.roots).toEqual([root, child]);
              expect(attempts).toBe(abandon ? 2 : 1);
            }),
          ).pipe(Effect.provide(state));
        }
      }),
    ).pipe(
      Effect.provide(Layer.merge(NativePlatformTest, layerRecordingFileSystem(NodeServices.layer))),
    ),
);

it.effect(
  "fresh instruction admissions reuse exact address digests and observe edits without rehashing unchanged targets",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const recorder = yield* FileSystemRecorder;
        const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const source = path.join(root, "AGENTS.md");
        yield* host.writeFileString(source, "first instruction");
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }).pipe(
          Layer.provide(WorkspaceFileWriteLocksLive),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
            ),
          ),
        );
        const observation = observeInstructionProjection({
          workspaceRoot: root,
          scope: "project",
          configuredAgents: ["claude-code"],
          symlinkSupported: true,
          config: { fileName: "AGENTS.md", gitignoreAliases: false },
          rows: new Map(),
        });
        const hashes = yield* Effect.acquireRelease(
          Effect.sync(() => vi.spyOn(Hash.prototype, "update")),
          (s) => Effect.sync(() => s.mockRestore()),
        );
        const addressInputs = () =>
          hashes.mock.calls.flatMap(([input]) =>
            typeof input === "string" && input.startsWith('{"address":') ? [input] : [],
          );
        const nativeReads = () => recorder.calls({ path: source, method: "readFile" }).length;
        const payloadHashes = (value: string) =>
          hashes.mock.calls.filter(([input]) => input === value).length;
        yield* Effect.gen(function* () {
          const first = yield* workspaceQuery(observation);
          const original = addressInputs();
          const originalReads = nativeReads();
          expect(original.length).toBeGreaterThan(0);
          expect(payloadHashes("first instruction")).toBe(1);
          const confirmed = yield* verifyWorkspaceRead(observation);
          expect(confirmed.witnesses).toEqual(first.witnesses);
          expect(addressInputs()).toEqual(original);
          expect(payloadHashes("first instruction")).toBe(1);
          expect(nativeReads()).toBeGreaterThan(originalReads);
          yield* host.writeFileString(source, "later instruction");
          const changed = yield* verifyWorkspaceRead(observation);
          const selected = (w: typeof changed) =>
            w.witnesses.find((entry) => entry.path === source)?.fingerprint;
          expect(selected(changed)).not.toBe(selected(first));
          expect(payloadHashes("later instruction")).toBe(1);
          for (const preimage of original)
            expect(addressInputs().filter((input) => input === preimage)).toHaveLength(1);
          expect(addressInputs().length).toBeGreaterThan(original.length);
        }).pipe(Effect.provide(state));
      }),
    ).pipe(
      Effect.provide(Layer.merge(NativePlatformTest, layerRecordingFileSystem(NodeServices.layer))),
    ),
);

it.effect.each([false, true])(
  "observes sources added during transition and reports a published copy edited before readback (edit=%s)",
  (edit) =>
    Effect.scoped(
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const recorder = yield* FileSystemRecorder;
        const root = yield* host.realPath(yield* host.makeTempDirectoryScoped());
        const child = path.join(root, "nested");
        const alias = path.join(child, "CLAUDE.md");
        yield* host.makeDirectory(child);
        yield* host.writeFileString(
          path.join(root, "axm.json"),
          JSON.stringify({ agents: ["claude-code"] }),
        );
        yield* host.writeFileString(path.join(root, "axm.lock"), "version = 1\n");
        yield* host.writeFileString(path.join(root, "AGENTS.md"), "# Root\n");
        const state = WorkspaceStateTest({
          scope: "project",
          projectRoot: decodeAbsolutePathSync(root),
          allowUninitialized: true,
        }).pipe(
          Layer.provide(WorkspaceFileWriteLocksLive),
          Layer.provide(
            ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(root, "home") } }),
            ),
          ),
        );
        const walks = () => recorder.calls({ path: child, method: "readDirectoryEntries" }).length;
        yield* Effect.gen(function* () {
          const rows = yield* AcceptedResolutionWriter;
          const result = yield* rows
            .withBatch(
              reconcileInstructions({
                workspaceRoot: root,
                scope: "project",
                configuredAgents: ["claude-code"],
                config: { fileName: "AGENTS.md", gitignoreAliases: false },
                symlinkSupported: false,
                transition: Effect.gen(function* () {
                  expect(walks()).toBe(1);
                  yield* host.writeFileString(
                    path.join(child, "AGENTS.md"),
                    "# Created during transition\n",
                  );
                }),
              }).pipe(
                Effect.provideService(AcceptedResolutionWriter, {
                  ...rows,
                  stageProjections: (changes) =>
                    rows.stageProjections(changes).pipe(
                      Effect.tap(() =>
                        Effect.gen(function* () {
                          expect(walks()).toBe(2);
                          expect(yield* host.readFileString(alias)).toBe(
                            "# Created during transition\n",
                          );
                          if (edit) yield* host.writeFileString(alias, "foreign replacement\n");
                        }).pipe(Effect.orDie),
                      ),
                    ),
                }),
              ),
            )
            .pipe(Effect.result);
          expect(walks()).toBe(3);
          expect(result._tag).toBe("Success");
          if (result._tag === "Success") {
            const item = result.success.snapshot.status.items.find(
              (item) => item.targetFile === alias,
            );
            expect(item).toMatchObject({
              observedForm: "copy",
              lastWrite: edit ? "modified" : "matches",
            });
          }
          expect(yield* host.readFileString(alias)).toBe(
            edit ? "foreign replacement\n" : "# Created during transition\n",
          );
        }).pipe(
          Effect.provide(
            Layer.mergeAll(state, ManagedOutputRowsTest(), NativeWriteAuthorityPermissive),
          ),
        );
      }),
    ).pipe(
      Effect.provide(Layer.merge(NativePlatformTest, layerRecordingFileSystem(NodeServices.layer))),
    ),
);
