/**
 * Publication verification against foreign changes that land between a
 * writer's publication and its recording. Real temporary files supply the
 * identities that verification compares; each foreign change is injected by
 * the publication callback before it delegates to `recordFilePublication`.
 */
import { describe, expect, it } from "@effect/vitest";
import { writeFileAtomic } from "@agentxm/host-primitives";
import * as Cause from "effect/Cause";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Ref from "effect/Ref";
import * as Tracer from "effect/Tracer";
import * as nodeFs from "node:fs";
import { createHash } from "node:crypto";

import {
  ReadableFileVersions,
  CanonicalNativePath,
  NativeLocationError,
  digestAdmittedText,
  resolveNativeReferent,
  withTransactionObservations,
} from "../locations/index.js";
import { CanonicalNativePathLive } from "../locations/live.js";
import { NativePlatformTest, NativeReadableFileVersionsTest } from "../locations/testing.js";
import { WorkspaceSnapshotError } from "./errors.js";
import { runWorkspaceTransaction } from "./testing.js";
import {
  FootprintRecorder,
  makeFootprintRecorder,
  prepareDirectoryPublication,
  recordFilePublication,
} from "./index.js";

import { WorkspaceTransactionScopeTest } from "./testing.js";

const platform = Layer.provideMerge(CanonicalNativePathLive, NativePlatformTest);

interface Fixture {
  readonly fs: FileSystem.FileSystem;
  readonly path: Path.Path;
  readonly root: string;
  readonly file: string;
}

/**
 * Publish `content` to `<root>/P/target.txt` (preimage `before\n`) inside a
 * transaction, apply `interfere` between publication and recording, then fail
 * the transition so rollback runs against whatever was recorded.
 */
const publishWithInterference = (
  content: string | Uint8Array,
  interfere: (fixture: Fixture) => Effect.Effect<void, unknown>,
) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs
      .makeTempDirectoryScoped({ prefix: "axm-publication-verification-" })
      .pipe(Effect.flatMap(resolveNativeReferent));
    yield* fs.makeDirectory(path.join(root, ".axm"));
    yield* fs.makeDirectory(path.join(root, "P"));
    const file = path.join(root, "P", "target.txt");
    yield* fs.writeFileString(file, "before\n");
    const fixture: Fixture = { fs, path, root, file };
    const footprint = yield* makeFootprintRecorder;
    const recorded = yield* Ref.make<Option.Option<WorkspaceSnapshotError>>(Option.none());
    const outcome = yield* runWorkspaceTransaction({
      claimDefaultTargets: false,
      targets: [file],
      transition: Effect.gen(function* () {
        yield* writeFileAtomic(fs, {
          targetPath: file,
          content,
          mapError: ({ cause }) => cause,
          onPublished: (publication) =>
            interfere(fixture).pipe(
              Effect.orDie,
              Effect.andThen(
                recordFilePublication({ path: file, change: "modified" }, publication),
              ),
              Effect.tapError((error) => Ref.set(recorded, Option.some(error))),
            ),
        });
        return yield* Effect.fail("later-step-failed" as const);
      }),
      validate: () => Effect.void,
    }).pipe(
      Effect.provide(
        WorkspaceTransactionScopeTest({
          workspaceDir: path.join(root, ".axm"),
          settingsPath: path.join(root, "axm.json"),
          lockPath: path.join(root, "axm.lock"),
        }),
      ),
      Effect.provideService(FootprintRecorder, footprint),
      Effect.flip,
    );
    return {
      ...fixture,
      outcome,
      refusal: yield* Ref.get(recorded),
      footprint: yield* Ref.get(footprint.ref),
    };
  });

/** Unrecorded bytes never become rollback authority: rollback retains the target. */
const expectRefusedAndRetained = Effect.fnUntraced(function* (
  result: Effect.Success<ReturnType<typeof publishWithInterference>>,
  cause: "publication-changed-before-recording",
) {
  expect(Option.map(result.refusal, ({ step, cause }) => ({ step, cause }))).toEqual(
    Option.some({ step: "verify-publication", cause }),
  );
  expect(result.footprint).toEqual([]);
  const outcome = result.outcome;
  if (typeof outcome === "string" || outcome._tag !== "WorkspaceRestorationIncomplete")
    return expect.fail("Expected retained recovery evidence");
  const transition = Option.getOrUndefined(Cause.findErrorOption(outcome.transitionCause));
  expect(transition).toBeInstanceOf(WorkspaceSnapshotError);
  expect(outcome.retained).toEqual([result.path.join("P", "target.txt")]);
  expect(outcome.recovery.map((entry) => [entry.kind, entry.originalPath])).toEqual([
    ["snapshot", result.file],
  ]);
  const recovery = outcome.recovery[0];
  if (recovery !== undefined)
    expect(yield* result.fs.readFileString(recovery.recoveryPath)).toBe("before\n");
  if (outcome.snapshotDir !== undefined)
    yield* result.fs.remove(outcome.snapshotDir, { recursive: true });
});

describe("file publication verification", () => {
  it.effect.each(["unchanged", "replaced", "linked"] as const)(
    "post-publication verification resolves the parent then checks one current entry: %s",
    (state) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const file = path.join(root, "target.txt");
        const foreign = path.join(root, "other.txt");
        yield* fs.makeDirectory(path.join(root, ".axm"));
        yield* fs.writeFileString(file, "before");
        yield* fs.writeFileString(foreign, "after");
        let recording = false;
        let changed = false;
        let statuses = 0;
        const port: FileSystem.FileSystem = {
          ...fs,
          lstat: (name) =>
            Effect.suspend(() => {
              if (recording && name === file) statuses++;
              return fs.lstat(name);
            }),
        };
        const spelling = Object.assign(
          (name: string) =>
            fs.realPath(name).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (!recording || changed || state === "unchanged" || name !== root) return;
                  changed = true;
                  if (state === "replaced") yield* fs.rename(foreign, file);
                  else {
                    yield* fs.rename(file, file + ".old");
                    yield* fs.symlink(foreign, file);
                  }
                }),
              ),
              Effect.mapError(
                (cause) => new NativeLocationError({ target: name, reason: "unreadable", cause }),
              ),
            ),
          { fileSystem: port, spellsAncestors: true as const },
        );
        const result = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [file],
          transition: writeFileAtomic(port, {
            targetPath: file,
            content: "after",
            mapError: ({ cause }) => cause,
            onPublished: (publication) =>
              Effect.suspend(() => {
                recording = true;
                return recordFilePublication({ path: file, change: "modified" }, publication).pipe(
                  Effect.ensuring(
                    Effect.sync(() => {
                      recording = false;
                    }),
                  ),
                );
              }),
          }).pipe(Effect.result),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: path.join(root, "axm.lock"),
            }).pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port))),
          ),
          Effect.provideService(CanonicalNativePath, spelling),
        );
        if (state === "unchanged") {
          expect(result._tag).toBe("Success");
          expect(statuses).toBe(1);
        } else {
          expect(changed).toBe(true);
          expect(result).toMatchObject({
            _tag: "Failure",
            failure: { _tag: "WorkspaceSnapshotError", step: "verify-publication" },
          });
          if (state === "linked") expect(yield* fs.readLink(file)).toBe(foreign);
        }
        expect(yield* fs.readFileString(file)).toBe("after");
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );
  it.effect.each([false, true])(
    "staged restoration verifies the current backup before publication with a donor edit %s",
    (edited) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs
          .makeTempDirectoryScoped()
          .pipe(Effect.flatMap(resolveNativeReferent));
        const file = path.join(root, "document");
        yield* fs.writeFileString(file, "original");
        let staged = 0;
        const port = FileSystem.make({
          ...fs,
          copy: (from, to, options) =>
            fs.copy(from, to, options).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (!to.startsWith(file + ".tmp.")) return;
                  staged++;
                  if (edited) yield* fs.writeFileString(from, "modified");
                }),
              ),
            ),
        });
        const result = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [file],
          transition: writeFileAtomic(port, {
            targetPath: file,
            content: "published",
            mapError: ({ cause }) => String(cause),
            onPublished: (witness) =>
              recordFilePublication({ path: file, change: "modified" }, witness),
          }).pipe(Effect.andThen(Effect.fail("later failure"))),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: path.join(root, "axm.lock"),
            }).pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port))),
          ),
          Effect.flip,
        );
        expect(staged).toBe(1);
        expect(
          (yield* fs.readDirectory(root)).filter((name) => name.startsWith("document.tmp.")),
        ).toEqual([]);
        expect(yield* fs.readFileString(file)).toBe(edited ? "published" : "original");
        if (!edited) return expect(result).toBe("later failure");
        if (typeof result === "string" || result._tag !== "WorkspaceRestorationIncomplete")
          return expect.fail("Expected the changed backup to be retained");
        expect(result.restorationCause).toMatchObject({ step: "stage" });
        const backup = result.recovery.find((entry) => entry.originalPath === file);
        if (backup === undefined) return expect.fail("Expected the backup recovery entry");
        expect(yield* fs.readFileString(backup.recoveryPath)).toBe("modified");
        if (result.snapshotDir !== undefined)
          yield* fs.remove(result.snapshotDir, { recursive: true });
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each([false, true])(
    "rollback reads an intact preimage once and preserves an earlier foreign edit %s",
    (edited) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs
          .makeTempDirectoryScoped()
          .pipe(Effect.flatMap(resolveNativeReferent));
        const file = path.join(root, "axm.lock");
        yield* fs.makeDirectory(path.join(root, ".axm"));
        yield* fs.writeFileString(file, "# initial\n");
        const phases: string[] = [];
        let restoring = false;
        let chmods = 0;
        const port = FileSystem.make({
          ...fs,
          readFile: (target) =>
            fs.readFile(target).pipe(
              Effect.tap(() =>
                Effect.gen(function* () {
                  if (!restoring || target !== file) return;
                  for (
                    let span: Tracer.AnySpan | undefined = Option.getOrUndefined(
                      yield* Effect.option(Effect.currentSpan),
                    );
                    span !== undefined;
                    span = span._tag === "Span" ? Option.getOrUndefined(span.parent) : undefined
                  ) {
                    if (
                      span._tag === "Span" &&
                      ["axm.rollback.restore", "axm.rollback.verify"].includes(span.name)
                    ) {
                      phases.push(span.name);
                      break;
                    }
                  }
                }),
              ),
            ),
          chmod: (target, mode) =>
            fs.chmod(target, mode).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (restoring && target === file) chmods++;
                }),
              ),
            ),
        });
        const result = yield* runWorkspaceTransaction({
          targets: [file],
          claimDefaultTargets: false,
          transition: Effect.gen(function* () {
            if (edited) yield* fs.writeFileString(file, "# foreign\n");
            restoring = true;
            return yield* Effect.fail("later unit failed");
          }),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: file,
            }).pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port))),
          ),
          Effect.flip,
        );
        expect(phases.filter((phase) => phase === "axm.rollback.restore")).toHaveLength(1);
        expect(chmods).toBe(0);
        expect(yield* fs.readFileString(file)).toBe(edited ? "# foreign\n" : "# initial\n");
        if (edited) {
          if (typeof result === "string" || result._tag !== "WorkspaceRestorationIncomplete")
            return expect.fail("Expected retained recovery evidence");
          expect(result.retained).toContain("axm.lock");
          if (result.snapshotDir !== undefined)
            yield* fs.remove(result.snapshotDir, { recursive: true });
        } else {
          expect(result).toBe("later unit failed");
          expect(phases.filter((phase) => phase === "axm.rollback.verify")).toHaveLength(1);
        }
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect.each([false, true])(
    "rollback independently verifies the selected regular file after restoration with replacement %s",
    (changed) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs
          .makeTempDirectoryScoped()
          .pipe(Effect.flatMap(resolveNativeReferent));
        const file = path.join(root, "axm.lock");
        const replacement = path.join(root, "replacement");
        const before = "name = 'same'\n";
        const foreign = "name = 'edit'\n";
        yield* fs.writeFileString(file, before);
        yield* fs.writeFileString(replacement, foreign);
        const stamp = yield* fs.stat(file);
        if (Option.isSome(stamp.mtime))
          yield* fs.utimes(replacement, stamp.mtime.value, stamp.mtime.value);
        let failing = false,
          restored = false,
          versionsAvailable = false;
        const opens: string[] = [];
        const afterRestoration = Tracer.make({
          span(options) {
            const span = new Tracer.NativeSpan(options);
            const end = span.end.bind(span);
            span.end = (time, exit) => {
              end(time, exit);
              if (span.name === "axm.rollback.restore" && !restored) {
                restored = true;
                if (changed) nodeFs.renameSync(replacement, file);
              }
            };
            return span;
          },
        });
        const measured = FileSystem.make({
          ...fs,
          readFile: (target) =>
            fs.readFile(target).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (failing && target === file) opens.push(new TextDecoder().decode(bytes));
                }),
              ),
            ),
        });
        const result = yield* withTransactionObservations(
          {},
          runWorkspaceTransaction({
            claimDefaultTargets: false,
            targets: [file],
            transition: Effect.gen(function* () {
              const versions = yield* ReadableFileVersions;
              versionsAvailable =
                versions !== undefined && (yield* versions.version(file)) !== undefined;
              failing = true;
              return yield* Effect.fail("refused operation");
            }),
            validate: () => Effect.void,
          }),
        ).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: file,
            }).pipe(
              Layer.provideMerge(NativeReadableFileVersionsTest),
              Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, measured)),
            ),
          ),
          Effect.withTracer(afterRestoration),
          Effect.flip,
        );
        expect(restored).toBe(true);
        if (changed) {
          expect(result).toMatchObject({ _tag: "WorkspaceRestorationIncomplete" });
          expect(opens.at(-1)).toBe(foreign);
          if (
            typeof result !== "string" &&
            result._tag === "WorkspaceRestorationIncomplete" &&
            result.snapshotDir
          )
            yield* fs.remove(result.snapshotDir, { recursive: true });
        } else {
          expect(result).toBe("refused operation");
          expect(opens).toEqual(versionsAvailable ? [] : [before, before]);
        }
        expect(yield* fs.readFileString(file)).toBe(changed ? foreign : before);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );
  it.effect.each(["absent", "symlink"] as const)(
    "an unchanged %s entry survives a failed transaction without another restoration action",
    (kind) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs
          .makeTempDirectoryScoped()
          .pipe(Effect.flatMap(resolveNativeReferent));
        const target = path.join(root, "protected");
        if (kind === "symlink") yield* fs.symlink("missing-referent", target);
        const old = kind === "symlink" ? (yield* fs.lstat(target)).ino : undefined;
        const actions: string[] = [];
        const observe = (name: string) =>
          Effect.gen(function* () {
            const span = Option.getOrUndefined(yield* Effect.option(Effect.currentSpan));
            if (span?._tag === "Span" && span.name === "axm.rollback.restore") actions.push(name);
          });
        const port: FileSystem.FileSystem = {
          ...fs,
          exists: (file) =>
            fs
              .exists(file)
              .pipe(Effect.tap(() => (file === target ? observe("exists") : Effect.void))),
          rename: (source, destination) =>
            fs
              .rename(source, destination)
              .pipe(
                Effect.tap(() => (destination === target ? observe("republished") : Effect.void)),
              ),
        };
        const result = yield* runWorkspaceTransaction({
          targets: [target],
          claimDefaultTargets: false,
          transition: Effect.fail("independent failure"),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir: path.join(root, ".axm"),
              settingsPath: path.join(root, "axm.json"),
              lockPath: path.join(root, "axm.lock"),
            }).pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, port))),
          ),
          Effect.flip,
        );
        expect(result).toBe("independent failure");
        expect(actions).toEqual([]);
        if (kind === "symlink") {
          expect((yield* fs.lstat(target)).ino).toEqual(old);
          expect(yield* fs.readLink(target)).toBe("missing-referent");
        } else expect(yield* fs.exists(target)).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("refuses the same bytes republished through a new entry", () =>
    Effect.gen(function* () {
      const result = yield* publishWithInterference("after\n", ({ fs, file }) =>
        Effect.gen(function* () {
          yield* fs.writeFileString(`${file}.foreign`, "after\n");
          yield* fs.rename(`${file}.foreign`, file);
        }),
      );
      yield* expectRefusedAndRetained(result, "publication-changed-before-recording");
      expect(yield* result.fs.readFileString(result.file)).toBe("after\n");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("refuses an in-place foreign edit of the same length", () =>
    Effect.gen(function* () {
      const result = yield* publishWithInterference("after\n", ({ fs, file }) =>
        fs.writeFileString(file, "AFTER\n"),
      );
      yield* expectRefusedAndRetained(result, "publication-changed-before-recording");
      expect(yield* result.fs.readFileString(result.file)).toBe("AFTER\n");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );

  it.effect("records byte content that round-trips and restores its preimage", () =>
    Effect.gen(function* () {
      const result = yield* publishWithInterference(
        Uint8Array.from([0x00, 0xff, 0x0a]),
        () => Effect.void,
      );
      expect(result.refusal).toEqual(Option.none());
      expect(result.outcome).toBe("later-step-failed");
      expect(result.footprint).toEqual([
        { path: result.file, change: "modified" },
        { path: result.file, change: "restored" },
      ]);
      expect(yield* result.fs.readFileString(result.file)).toBe("before\n");
    }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});

describe("directory publication verification", () => {
  it.effect(
    "changed regular tree bytes serve rollback and the footprint with one preimage and one readback",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs
          .makeTempDirectoryScoped({ prefix: "axm-directory-footprint-" })
          .pipe(Effect.flatMap(resolveNativeReferent));
        const workspaceDir = path.join(root, ".axm");
        const directory = path.join(root, "tree");
        const file = path.join(directory, "body");
        yield* fs.makeDirectory(workspaceDir);
        yield* fs.makeDirectory(directory);
        yield* fs.writeFileString(file, "before");
        const reads: string[] = [];
        let directoryStatuses = 0;
        const observed = {
          ...fs,
          lstat: (target: string) =>
            Effect.suspend(() => {
              if (target === directory) directoryStatuses++;
              return fs.lstat(target);
            }),
          readFile: (target: string) =>
            fs.readFile(target).pipe(
              Effect.tap((bytes) =>
                Effect.sync(() => {
                  if (target === file) reads.push(new TextDecoder().decode(bytes));
                }),
              ),
            ),
        };
        const footprint = yield* makeFootprintRecorder;
        let strictComparisons = 0;
        const transition = Effect.gen(function* () {
          const publish = (bytes: string) =>
            Effect.gen(function* () {
              const publication = yield* prepareDirectoryPublication(
                directory,
                fs.exists(directory),
                Effect.sync(() => {
                  strictComparisons += 1;
                  return Option.some("valid");
                }),
                (names) => [...names].every((entry) => entry === "" || entry === "body"),
                { bytes: ["body"], textDigests: ["body"] },
              );
              expect(publication.present).toBe(true);
              yield* fs.rename(directory, directory + "-old");
              yield* fs.makeDirectory(directory);
              yield* fs.writeFileString(file, bytes);
              yield* fs.remove(directory + "-old", { recursive: true });
              const beforeReadback = directoryStatuses;
              const installed = yield* publication.published;
              expect(directoryStatuses - beforeReadback).toBe(1);
              expect([...installed.keys()]).toEqual(["body"]);
              expect(new TextDecoder().decode(installed.get("body"))).toBe(bytes);
              const digest = yield* digestAdmittedText(
                observed,
                file,
                bytes,
                Effect.succeed("recomputed"),
              );
              expect(digest).toBe(createHash("sha256").update(bytes).digest("hex"));
              expect(
                yield* digestAdmittedText(observed, file, bytes + "!", Effect.succeed("changed")),
              ).toBe("changed");
              expect(yield* digestAdmittedText(fs, file, bytes, Effect.succeed("other-port"))).toBe(
                "other-port",
              );
            });
          yield* publish("after");
          expect(reads).toEqual(["before", "after"]);
          expect(strictComparisons).toBe(0);
          expect(yield* Ref.get(footprint.ref)).toEqual([{ path: directory, change: "modified" }]);
          reads.length = 0;
          yield* publish("after");
          expect(reads).toEqual(["after", "after"]);
          expect(strictComparisons).toBe(0);
          expect(yield* Ref.get(footprint.ref)).toHaveLength(1);
          return yield* Effect.fail("undo-both" as const);
        });
        const failure = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [],
          transition,
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir,
              settingsPath: path.join(root, "axm.json"),
              lockPath: path.join(root, "axm.lock"),
            }),
          ),
          Effect.provideService(FootprintRecorder, footprint),
          Effect.provideService(FileSystem.FileSystem, observed),
          Effect.flip,
        );
        expect(failure).toBe("undo-both");
        expect(yield* fs.readFileString(file)).toBe("before");
      }).pipe(Effect.scoped, Effect.provide(platform)),
  );
});
