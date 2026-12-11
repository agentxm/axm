import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Cause from "effect/Cause";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import { NativeWriteAuthority } from "../agent-adapters/index.js";
import { runWorkspaceTransaction, WorkspaceTransactionScopeTest } from "../settlement/testing.js";
import { readContainerReceipts } from "../locations/index.js";
import { NativePlatformTest } from "../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { ProjectionDigestSchema, ProjectionUnitPathSchema } from "../workspace-state/index.js";
import { WorkspaceReadTest } from "../workspace-state/testing.js";
import { reconcileNativeManagedRegion, type NativeManagedRegionArgs } from "./index.js";
import { NativeWriteAuthorityLive } from "./live.js";

const regionArgs = (
  root: string,
  region: "rules" | "knowledge",
  body: string,
): NativeManagedRegionArgs => {
  const owner = {
    name: "guide",
    ref: `@acme/${region}/guide`,
    root: `agent_extensions/registry.agentxm.ai/@acme/${region}/guide`,
    scope: "project" as const,
  };
  return {
    workspaceRoot: root,
    ownerRoot: root,
    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
    scope: "project",
    targetPath: `${root}/AGENTS.md`,
    displayPath: ProjectionUnitPathSchema.make("AGENTS.md"),
    region,
    body,
    gen: ProjectionDigestSchema.make(`sha256:${"a".repeat(64)}`),
    recorded: Option.none(),
    contributors: body.length === 0 ? [] : [owner],
    ownership: [owner],
    configuredAgentIds: ["codex"],
    eligible: body.length > 0,
  };
};

/** The receipt unit a region's insertion is recorded under. */
const regionUnit = (root: string, region: string) => JSON.stringify([region, "project", root]);

describe("native region withdrawal receipts", () => {
  it.effect(
    "renders from the changed region base after a read-only preview and exclusive admission",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const target = path.join(root, "AGENTS.md");
        yield* fs.writeFileString(target, "# Original\n");
        const args = regionArgs(root, "rules", "managed body");
        const compared = yield* Effect.gen(function* () {
          const preview = yield* reconcileNativeManagedRegion({ ...args, dryRun: true });
          const previewText = yield* fs.readFileString(target);
          const applied = yield* reconcileNativeManagedRegion(args).pipe(
            Effect.updateService(NativeWriteAuthority, (writer) => ({
              ...writer,
              withExclusiveWrite: (file, effect) =>
                writer.withExclusiveWrite(
                  file,
                  fs
                    .writeFileString(target, "# Foreign addition\n")
                    .pipe(
                      Effect.orDie,
                      Effect.andThen(typeof effect === "function" ? effect(undefined) : effect),
                    ),
                ),
            })),
          );
          return { preview, previewText, applied, published: yield* fs.readFileString(target) };
        }).pipe(
          Effect.provide(
            NativeWriteAuthorityLive.pipe(
              Layer.provide(
                Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
              ),
            ),
          ),
        );
        expect(compared.preview.changed).toBe(true);
        expect(compared.previewText).toBe("# Original\n");
        expect(compared.applied.changed).toBe(true);
        expect(compared.published).toContain("# Foreign addition");
        expect(compared.published).toContain("managed body");
        expect(compared.published).not.toContain("# Original");
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each(["before publication is recorded", "after the insertion receipt"] as const)(
    "preserves a competing managed-region edit %s",
    (boundary) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const target = path.join(root, "AGENTS.md");
        const previous = "# Original instructions\n";
        const foreign = "# A competing editor owns this text\n";
        yield* fs.writeFileString(target, previous);
        const authority = NativeWriteAuthorityLive.pipe(
          Layer.provide(
            Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
          ),
        );
        let injected = false;
        const replace = fs.writeFileString(target, foreign).pipe(
          Effect.orDie,
          Effect.tap(() =>
            Effect.sync(() => {
              injected = true;
            }),
          ),
        );
        const transition = reconcileNativeManagedRegion(regionArgs(root, "rules", "body")).pipe(
          Effect.updateService(NativeWriteAuthority, (writer) => ({
            ...writer,
            record: (change, publication) =>
              (boundary === "before publication is recorded" ? replace : Effect.void).pipe(
                Effect.andThen(writer.record(change, publication)),
              ),
            recordInsertion: (request) =>
              writer
                .recordInsertion(request)
                .pipe(
                  Effect.tap(() =>
                    boundary === "after the insertion receipt" ? replace : Effect.void,
                  ),
                ),
          })),
        );
        const result = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [target],
          transition,
          validate: () => Effect.void,
        }).pipe(
          Effect.provide([
            authority,
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: path.join(root, "axm.lock"),
            }),
          ]),
          Effect.result,
        );
        expect(injected).toBe(true);
        expect(yield* fs.readFileString(target)).toBe(foreign);
        if (result._tag !== "Failure" || result.failure._tag !== "WorkspaceRestorationIncomplete")
          return expect.fail("Expected retained rollback evidence for the competing native edit");
        const cause = Option.getOrUndefined(Cause.findErrorOption(result.failure.transitionCause));
        expect(cause).toMatchObject(
          boundary === "before publication is recorded"
            ? { _tag: "NativeWriteRefused" }
            : { _tag: "ManagedRegionViolation", reason: "Native region readback changed" },
        );
        if (result.failure.snapshotDir !== undefined) {
          const retained = result.failure.snapshotDir;
          yield* Effect.addFinalizer(() =>
            fs.remove(retained, { recursive: true, force: true }).pipe(Effect.orDie),
          );
        }
        const recovery = result.failure.recovery.find((entry) => entry.originalPath === target);
        expect(recovery?.kind).toBe("snapshot");
        if (recovery !== undefined)
          expect(yield* fs.readFileString(recovery.recoveryPath)).toBe(previous);
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each([
    { when: 1, change: "edit" },
    { when: 2, change: "edit" },
    { when: 1, change: "replacement" },
    { when: 2, change: "replacement" },
  ] as const)(
    "preserves a native $change during receipt read $when of managed-region withdrawal",
    ({ when, change }) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const target = path.join(root, "AGENTS.md");
        const store = path.join(root, ".axm", "projection-containers.json");
        const foreign = "# Independent instruction edit\n";
        yield* fs.writeFileString(target, "# Original instructions\n");
        let armed = false;
        let changed = false;
        let selected = 0;
        let competingText = foreign;
        let competingInode: Option.Option<bigint> = Option.none();
        const port: FileSystem.FileSystem = {
          ...fs,
          readFileString: (file, encoding) =>
            fs.readFileString(file, encoding).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (armed && file === store && ++selected === when) {
                    changed = true;
                    if (change === "replacement") {
                      competingText = yield* fs.readFileString(target);
                      yield* fs.rename(target, path.join(root, "original-instructions"));
                    }
                    yield* fs.writeFileString(target, competingText);
                    competingInode = (yield* fs.stat(target)).ino;
                  }
                }),
              ),
            ),
        };
        const authority = NativeWriteAuthorityLive.pipe(
          Layer.provide(
            Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
          ),
        );
        const run = Effect.gen(function* () {
          yield* reconcileNativeManagedRegion(regionArgs(root, "rules", "rule body"));
          yield* reconcileNativeManagedRegion(regionArgs(root, "knowledge", "knowledge body"));
          const before = yield* fs.readFileString(store);
          armed = true;
          const result = yield* runWorkspaceTransaction({
            claimDefaultTargets: false,
            transition: reconcileNativeManagedRegion(regionArgs(root, "rules", "")),
            validate: () => Effect.void,
          }).pipe(Effect.result);
          expect(changed).toBe(true);
          expect(yield* fs.readFileString(target)).toBe(competingText);
          expect((yield* fs.stat(target)).ino).toEqual(competingInode);
          expect(result._tag).toBe("Failure");
          expect(yield* fs.readFileString(store)).toBe(before);
        });
        yield* run.pipe(
          Effect.provide([
            authority,
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: path.join(root, "axm.lock"),
            }),
          ]),
          Effect.provideService(FileSystem.FileSystem, port),
        );
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("keeps another region's receipts when one region withdraws", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = path.join(root, "AGENTS.md");
      yield* fs.writeFileString(file, "# Foreign instructions\r\n\r\n");
      const authority = NativeWriteAuthorityLive.pipe(
        Layer.provide(
          Layer.merge(WorkspaceReadTest({ baseDir: root }), WorkspaceFileWriteLocksLive),
        ),
      );
      for (const region of ["rules", "knowledge"] as const)
        yield* reconcileNativeManagedRegion(regionArgs(root, region, `${region} body`)).pipe(
          Effect.provide(authority),
        );
      const units = Effect.map(readContainerReceipts(path.join(root, ".axm")), ({ entries }) =>
        entries.map(({ unit }) => unit).sort(),
      );
      expect(yield* units).toEqual(
        [regionUnit(root, "knowledge"), regionUnit(root, "rules")].sort(),
      );

      yield* reconcileNativeManagedRegion(regionArgs(root, "knowledge", "")).pipe(
        Effect.provide(authority),
      );
      expect(yield* fs.readFileString(file)).not.toContain("axm:knowledge");
      expect(yield* units).toEqual([regionUnit(root, "rules")]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
