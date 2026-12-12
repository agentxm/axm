import { groupInstallTargetsByDirectory } from "@agentxm/workspace-kernel/materialization";
import { writeFileSync } from "node:fs";
import { NativeWriteAuthorityLive } from "@agentxm/workspace-kernel/projection/live";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import {
  captureCopiedDirectory,
  copiedDirectoryReceiptPath,
  resolveNativeReferent,
} from "@agentxm/workspace-kernel/locations";

import { WorkspaceTransactionScopeTest } from "@agentxm/workspace-kernel/settlement/testing";
import * as Cause from "effect/Cause";
import * as Deferred from "effect/Deferred";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import { NativeWriteAuthority, NativeWriteRefused } from "@agentxm/workspace-kernel/agent-adapters";
import { NativeWriteAuthorityPermissive } from "@agentxm/workspace-kernel/agent-adapters/testing";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import { OfflineHttpClient, RegistryTransportTest } from "@agentxm/registry-client/testing";
import { runWorkspaceTransaction } from "@agentxm/workspace-kernel/settlement/testing";
import {
  computeMaterializedTreeIntegrity,
  computeSkillPathsForLayout,
  resolveProjectWorkspaceLayout,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  WorkspaceReadTest,
  exactVersion,
  extensionName,
  handle,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import { makeAbsolutePath } from "@agentxm/extension-model/unstable/path-types";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { RegistrySkillRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";
import {
  ensureSkillAgentArtifact,
  inspectSkillAgentArtifact,
  skillPlacementSource,
  materializeSkillCanonical,
  removeSkillAgentArtifact,
  removeSkillAgentArtifactForSources,
  type CanonicalReuseContext,
} from "./materialization.js";

const fixture = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const baseDir = yield* fs.makeTempDirectoryScoped({ prefix: "axm-skill-native-" });
  const source = path.join(baseDir, "source", "review");
  const targetDir = path.join(baseDir, ".agents/skills");
  yield* fs.makeDirectory(source, { recursive: true });
  yield* fs.writeFileString(path.join(source, "SKILL.md"), "# Source must survive\n");
  const args = {
    nativeRoots: [baseDir],
    nativeInsertionEligible: true,
    baseDir,
    canonicalSkillSrcPath: source,
    targetDir,
    sanitizedName: "review",
  };
  return { fs, path, source, target: path.join(targetDir, "review"), args };
});

const previousCopiedFiles = ["SKILL.md", "README.md", "notes.txt"];

/** A copy at the target whose receipt names a previous canonical source. */
const previousSourceCopy = Effect.gen(function* () {
  const context = yield* fixture;
  const { fs, path, target, args } = context;
  const previous = path.join(args.baseDir, "previous", "review");
  for (const directory of [previous, target]) {
    yield* fs.makeDirectory(directory, { recursive: true });
    for (const name of previousCopiedFiles)
      yield* fs.writeFileString(path.join(directory, name), `Previous ${name}\n`);
    yield* fs.symlink("README.md", path.join(directory, "link"));
  }
  const previousSource = yield* resolveNativeReferent(previous);
  expect(Option.isSome(yield* captureCopiedDirectory(target, previousSource))).toBe(true);
  return { ...context, previous, receiptPath: yield* copiedDirectoryReceiptPath(target) };
});

describe("Skill native materialization", () => {
  it.effect.each(["direct", "transaction"] as const)(
    "preserves an owned Skill link outside the native writer's workspace on a %s write",
    (mode) =>
      Effect.gen(function* () {
        const { fs, path, target, args } = yield* fixture;
        const previous = path.join(args.baseDir, "previous", "review");
        const otherWorkspace = path.join(args.baseDir, "other-workspace");
        yield* fs.makeDirectory(otherWorkspace);
        yield* fs.makeDirectory(previous, { recursive: true });
        yield* fs.writeFileString(path.join(previous, "SKILL.md"), "Previous Skill\n");
        yield* fs.makeDirectory(args.targetDir, { recursive: true });
        const linkText = path.relative(args.targetDir, previous);
        yield* fs.symlink(linkText, target);
        const original = yield* fs.lstat(target);
        expect(Option.isSome(original.ino)).toBe(true);
        const write = ensureSkillAgentArtifact({
          ...args,
          previousCanonicalSkillSrcPaths: [previous],
        });
        const apply =
          mode === "direct"
            ? write
            : runWorkspaceTransaction({
                claimDefaultTargets: false,
                transition: write,
                validate: () => Effect.void,
              }).pipe(
                Effect.provide(
                  WorkspaceTransactionScopeTest({
                    workspaceDir: path.join(args.baseDir, ".axm"),
                    settingsPath: path.join(args.baseDir, "axm.json"),
                    lockPath: path.join(args.baseDir, "axm.lock"),
                  }),
                ),
              );
        const result = yield* apply.pipe(
          Effect.provide(
            NativeWriteAuthorityLive.pipe(
              Layer.provide(
                Layer.merge(
                  WorkspaceReadTest({ baseDir: otherWorkspace }),
                  WorkspaceFileWriteLocksLive,
                ),
              ),
            ),
          ),
          Effect.result,
        );
        expect(result).toMatchObject({
          _tag: "Failure",
          failure: {
            _tag: "SkillMaterializationFailed",
            cause: {
              _tag: "NativeWriteRefused",
              cause: { _tag: "NativeLocationError", reason: "escape" },
            },
          },
        });
        expect((yield* fs.lstat(target)).ino).toEqual(original.ino);
        expect(yield* fs.readLink(target)).toBe(linkText);
        expect(yield* fs.readFileString(path.join(target, "SKILL.md"))).toBe("Previous Skill\n");
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each(["directory", "symlink"] as const)(
    "preserves a %s that appears after Skill placement selection",
    (kind) =>
      Effect.gen(function* () {
        const { fs, path, target, args } = yield* fixture;
        const authority = yield* NativeWriteAuthority;
        const neighbor = path.join(args.baseDir, "another package");
        yield* fs.makeDirectory(neighbor);
        const prepared = fs.makeDirectory(args.targetDir, { recursive: true }).pipe(
          Effect.andThen(
            kind === "directory" ? fs.makeDirectory(target) : fs.symlink(neighbor, target),
          ),
          Effect.andThen(fs.writeFileString(path.join(target, "retained.txt"), "retained")),
          Effect.mapError((cause) => new NativeWriteRefused({ path: target, cause })),
          Effect.as(Effect.void),
        );
        const outcome = yield* ensureSkillAgentArtifact(args).pipe(
          Effect.provideService(NativeWriteAuthority, {
            ...authority,
            prepareParentDirectories: () => prepared,
          }),
          Effect.result,
        );
        expect(outcome._tag).toBe("Failure");
        expect(yield* fs.readFileString(path.join(target, "retained.txt"))).toBe("retained");
        if (kind === "symlink") expect(yield* fs.readLink(target)).toBe(neighbor);
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
      ),
  );
  it.effect(
    "reopens the native Skill destination when its directory changes after physical grouping",
    () =>
      Effect.gen(function* () {
        const { fs, path, source, target, args } = yield* fixture;
        yield* fs.makeDirectory(args.targetDir, { recursive: true });
        yield* fs.symlink(source, target);
        const [location] = yield* groupInstallTargetsByDirectory([], args.baseDir);
        expect(location?.targetDir).toBe(yield* fs.realPath(args.targetDir));
        if (!location) return expect.unreachable("Expected the shared Skill directory");
        yield* fs.rename(args.targetDir, args.targetDir + "-prior");
        yield* fs.makeDirectory(args.targetDir);
        yield* fs.makeDirectory(target);
        yield* fs.writeFileString(path.join(target, "foreign.md"), "preserve");
        const result = yield* ensureSkillAgentArtifact({
          ...args,
          targetDir: location.targetDir,
        }).pipe(Effect.result);
        expect(result._tag).toBe("Failure");
        expect(yield* fs.readFileString(path.join(target, "foreign.md"))).toBe("preserve");
        expect(yield* fs.readLink(path.join(args.targetDir + "-prior", args.sanitizedName))).toBe(
          source,
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
      ),
  );

  it.effect(
    "current and absent outputs skip prior source routes and a redirected link is checked afresh",
    () =>
      Effect.gen(function* () {
        const { fs, path, source, target, args } = yield* fixture;
        const previous = path.join(args.baseDir, "prior");
        const foreign = path.join(args.baseDir, "personal");
        yield* fs.makeDirectory(args.targetDir, { recursive: true });
        yield* fs.makeDirectory(previous);
        yield* fs.makeDirectory(foreign);
        const native: string[] = [];
        const port = {
          ...fs,
          realPath: (file: string) =>
            Effect.suspend(() => {
              native.push(file);
              return fs.realPath(file);
            }),
        };
        const inspect = inspectSkillAgentArtifact({
          ...args,
          previousCanonicalSkillSrcPaths: [source, previous],
        }).pipe(Effect.provideService(FileSystem.FileSystem, port));
        expect((yield* inspect).state).toBe("ready");
        expect(native).not.toContain(previous);
        yield* fs.symlink(source, target);
        native.length = 0;
        expect((yield* inspect).state).toBe("current");
        expect(native.filter((file) => file === source)).toHaveLength(1);
        expect(native).not.toContain(previous);
        yield* fs.remove(target);
        yield* fs.symlink(foreign, target);
        native.length = 0;
        expect(yield* Effect.flip(inspect)).toMatchObject({ _tag: "SkillMaterializationFailed" });
        expect(native).toContain(previous);
        expect(yield* fs.readLink(target)).toBe(foreign);
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "Skill destinations inspect the same active authority root once and reopen a replaced root before the next placement",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const temp = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
        const root = path.join(temp, "workspace"),
          first = path.join(temp, "first"),
          second = path.join(temp, "second");
        yield* fs.makeDirectory(first);
        yield* fs.makeDirectory(second);
        yield* fs.symlink(first, root);
        const source = path.join(temp, "skill");
        yield* fs.makeDirectory(source);
        const started = yield* Deferred.make<void>(),
          release = yield* Deferred.make<void>();
        let links = 0;
        const observed = {
          ...fs,
          readLink: (file: string) =>
            Effect.gen(function* () {
              if (file === root) {
                links++;
                yield* Deferred.succeed(started, undefined);
                yield* Deferred.await(release);
              }
              return yield* fs.readLink(file);
            }),
        };
        yield* Effect.gen(function* () {
          const { readNativeEntry } = yield* skillPlacementSource(source, 2, [root]);
          if (readNativeEntry === undefined)
            return expect.unreachable("Expected two Skill outputs");
          const one = yield* readNativeEntry(root).pipe(
            Effect.forkChild({ startImmediately: true }),
          );
          yield* Deferred.await(started);
          const two = yield* readNativeEntry(root).pipe(
            Effect.forkChild({ startImmediately: true }),
          );
          yield* Deferred.succeed(release, undefined);
          for (const fiber of [one, two])
            expect((yield* Fiber.join(fiber)).address.referentPath).toBe(first);
          expect(links).toBe(1);
          yield* fs.remove(root);
          yield* fs.symlink(second, root);
          expect((yield* readNativeEntry(root)).address.referentPath).toBe(second);
          expect(links).toBe(2);
          yield* fs.makeDirectory(path.join(second, "skills"));
          const inspected = yield* inspectSkillAgentArtifact({
            canonicalSkillSrcPath: source,
            targetDir: path.join(root, "skills"),
            sanitizedName: "review",
            nativeRoots: [root],
            baseDir: root,
            readNativeEntry,
            nativeInsertionEligible: true,
          });
          expect(inspected.address.entryPath).toBe(path.join(second, "skills/review"));
          expect(links).toBe(3);
        }).pipe(Effect.provideService(FileSystem.FileSystem, observed));
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("concurrent Skill destinations share only an active native source inspection", () =>
    Effect.gen(function* () {
      const { fs, source } = yield* fixture;
      const canonical = yield* fs.realPath(source);
      const started = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      let sourceCalls = 0;
      let foreignCalls = 0;
      const selected = {
        ...fs,
        realPath: (entry: string) =>
          Effect.gen(function* () {
            if (entry === canonical) {
              sourceCalls++;
              yield* Deferred.succeed(started, undefined);
              yield* Deferred.await(release);
            }
            return yield* fs.realPath(entry);
          }),
      };
      const foreign = {
        ...fs,
        realPath: (entry: string) =>
          Effect.suspend(() => {
            if (entry === canonical) foreignCalls++;
            return fs.realPath(entry);
          }),
      };
      yield* Effect.gen(function* () {
        expect((yield* skillPlacementSource(canonical, 1, [])).readNativeEntry).toBeUndefined();
        const readEntry = (yield* skillPlacementSource(canonical, 2, [])).readNativeEntry;
        if (readEntry === undefined)
          return yield* Effect.die("Expected two selected Skill outputs");
        const read = Effect.map(readEntry(canonical), (found) => found.address);
        const first = yield* read.pipe(Effect.forkChild({ startImmediately: true }));
        yield* Deferred.await(started);
        const second = yield* read.pipe(Effect.forkChild({ startImmediately: true }));
        const independent = yield* read.pipe(Effect.provideService(FileSystem.FileSystem, foreign));
        expect(independent.referentPath).toBe(canonical);
        expect(foreignCalls).toBe(1);
        yield* Deferred.succeed(release, undefined);
        expect((yield* Fiber.join(first)).referentPath).toBe(canonical);
        expect((yield* Fiber.join(second)).referentPath).toBe(canonical);
        expect(sourceCalls).toBe(1);
        yield* fs.rename(canonical, canonical + "-replacement");
        yield* fs.symlink(canonical + "-replacement", canonical);
        expect((yield* read).referentPath).toBe(canonical + "-replacement");
        expect(sourceCalls).toBe(2);
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, selected),
        Effect.ensuring(Deferred.succeed(release, undefined)),
      );
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect.each(["redirected", "dangling"] as const)(
    "Skill placement inspects the source once and reopens its actual route after directory preparation: %s",
    (mode) =>
      Effect.gen(function* () {
        const { fs, path, source, target, args } = yield* fixture;
        const actual = yield* fs.realPath(source);
        const changed = path.join(path.dirname(actual), "changed");
        yield* fs.makeDirectory(args.targetDir, { recursive: true });
        if (mode === "redirected") yield* fs.makeDirectory(changed);
        let prepared = false;
        const lookups: boolean[] = [];
        const counted = {
          ...fs,
          realPath: (file: string) =>
            Effect.suspend(() => {
              if (file === actual) lookups.push(prepared);
              return fs.realPath(file);
            }),
        };
        const authority = yield* NativeWriteAuthority;
        const selecting = NativeWriteAuthority.of({
          ...authority,
          prepareParentDirectories: () =>
            Effect.gen(function* () {
              yield* fs.rename(actual, actual + "-old");
              yield* fs.symlink(changed, actual);
              prepared = true;
            }).pipe(
              Effect.as(Effect.void),
              Effect.mapError((cause) => new NativeWriteRefused({ path: actual, cause })),
            ),
        });
        const result = yield* ensureSkillAgentArtifact({
          ...args,
          canonicalSkillSrcPath: actual,
        }).pipe(
          Effect.provideService(FileSystem.FileSystem, counted),
          Effect.provideService(NativeWriteAuthority, selecting),
          Effect.result,
        );
        expect(lookups).toEqual([false, true]);
        if (mode === "redirected") {
          expect(result).toMatchObject({ _tag: "Success", success: "created" });
          expect(path.resolve(path.dirname(target), yield* fs.readLink(target))).toBe(changed);
        } else {
          expect(result._tag).toBe("Failure");
          expect(yield* fs.exists(target)).toBe(false);
        }
        expect(yield* fs.readFileString(path.join(actual + "-old", "SKILL.md"))).toBe(
          "# Source must survive\n",
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
      ),
  );

  for (const { name, markerLocation, occupied } of [
    {
      name: "a direct Skill writer refuses a workspace marker introduced while reading the selected canonical source",
      markerLocation: "ancestor",
      occupied: false,
    },
    {
      name: "a direct writer refuses a marker introduced while selecting the source of an absent Skill",
      markerLocation: "parent",
      occupied: false,
    },
    {
      name: "a direct writer refuses a marker introduced while selecting the source of an occupied Skill",
      markerLocation: "parent",
      occupied: true,
    },
  ] as const) {
    it.effect(name, () =>
      Effect.gen(function* () {
        const { fs, path, source, target, args } = yield* fixture;
        yield* fs.makeDirectory(args.targetDir, { recursive: true });
        const previous = path.join(args.baseDir, "previous-source");
        if (occupied) yield* fs.symlink(previous, target);
        const markerDir =
          markerLocation === "ancestor" ? path.dirname(args.targetDir) : args.targetDir;
        const marker = path.join(markerDir, "axm.json");
        const { readNativeEntry } = yield* skillPlacementSource(source, 2, args.nativeRoots);
        if (!readNativeEntry) return yield* Effect.die("Expected native source reader");
        let replacements = 0;
        const result = yield* ensureSkillAgentArtifact({
          ...args,
          ...(occupied && { previousCanonicalSkillSrcPaths: [previous] }),
          readNativeEntry: (file) =>
            readNativeEntry(file).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (file === source && replacements === 0) {
                    writeFileSync(marker, "{}");
                    replacements++;
                  }
                }),
              ),
            ),
        }).pipe(
          Effect.provide(
            NativeWriteAuthorityLive.pipe(
              Layer.provide(
                Layer.merge(
                  WorkspaceReadTest({ baseDir: yield* fs.realPath(args.baseDir) }),
                  WorkspaceFileWriteLocksLive,
                ),
              ),
            ),
          ),
          Effect.result,
        );
        expect(replacements).toBe(1);
        expect(result).toMatchObject({
          _tag: "Failure",
          failure: {
            _tag: "SkillMaterializationFailed",
            cause: {
              _tag: "NativeWriteRefused",
              cause: { _tag: "NativeLocationError", reason: "workspace-conflict" },
            },
          },
        });
        if (occupied) expect(yield* fs.readLink(target)).toBe(previous);
        else expect(yield* fs.exists(target)).toBe(false);
        expect(yield* fs.readFileString(marker)).toBe("{}");
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
    );
  }

  it.effect(
    "an existing Skill directory still requires the configured writer to grant the target",
    () =>
      Effect.gen(function* () {
        const { fs, args, target } = yield* fixture;
        yield* fs.makeDirectory(args.targetDir, { recursive: true });
        const native = yield* NativeWriteAuthority;
        const reason = "The configured writer is read-only";
        const refused = yield* ensureSkillAgentArtifact(args).pipe(
          Effect.provideService(
            NativeWriteAuthority,
            NativeWriteAuthority.of({
              ...native,
              prepareParentDirectories: ({ path }) =>
                Effect.fail(new NativeWriteRefused({ path, cause: reason })),
            }),
          ),
          Effect.flip,
        );
        expect(refused).toMatchObject({
          _tag: "SkillMaterializationFailed",
          cause: { _tag: "NativeWriteRefused", path: target, cause: reason },
        });
        expect(yield* fs.exists(target)).toBe(false);
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
      ),
  );

  it.effect("restores the owned link when interrupted after native removal", () =>
    Effect.gen(function* () {
      const { fs, path, source, target, args } = yield* fixture;
      const workspaceDir = path.join(args.baseDir, ".axm");
      yield* fs.makeDirectory(workspaceDir);
      yield* fs.makeDirectory(args.targetDir, { recursive: true });
      yield* fs.symlink(source, target);
      const before = (yield* fs.readDirectory(args.baseDir, { recursive: true })).sort();
      const published = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const selected = yield* fs.lstat(target);
      const controlled = {
        ...fs,
        rename: (from: string, to: string) =>
          fs
            .rename(from, to)
            .pipe(
              Effect.andThen(
                from === target
                  ? Deferred.succeed(published, undefined).pipe(
                      Effect.andThen(Deferred.await(release)),
                    )
                  : Effect.void,
              ),
            ),
      };

      yield* Effect.gen(function* () {
        const transaction = yield* runWorkspaceTransaction({
          claimDefaultTargets: false,
          targets: [args.targetDir],
          transition: removeSkillAgentArtifact(args),
          validate: () => Effect.void,
        }).pipe(
          Effect.provide(
            WorkspaceTransactionScopeTest({
              workspaceDir,
              settingsPath: path.join(args.baseDir, "axm.json"),
              lockPath: path.join(args.baseDir, "axm.lock"),
            }),
          ),
          Effect.provideService(FileSystem.FileSystem, controlled),
          Effect.forkChild,
        );
        yield* Deferred.await(published);
        expect(yield* fs.exists(target)).toBe(false);
        const interrupt = yield* Fiber.interrupt(transaction).pipe(
          Effect.forkChild({ startImmediately: true }),
        );
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(interrupt);
        const exit = yield* Fiber.await(transaction);
        expect(Exit.isFailure(exit)).toBe(true);
        if (Exit.isFailure(exit)) {
          expect(Cause.hasInterruptsOnly(exit.cause), JSON.stringify(exit.cause)).toBe(true);
        }
        expect((yield* fs.readDirectory(args.baseDir, { recursive: true })).sort()).toEqual(before);
        expect(yield* fs.readLink(target)).toBe(source);
        expect((yield* fs.lstat(target)).ino).toEqual(selected.ino);
        expect(yield* fs.readFileString(path.join(source, "SKILL.md"))).toBe(
          "# Source must survive\n",
        );
      }).pipe(Effect.ensuring(Deferred.succeed(release, undefined)));
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("keeps a replacement link when the source check selected the old one", () =>
    Effect.gen(function* () {
      const { fs, path, source, target, args } = yield* fixture;
      const neighbor = path.join(args.baseDir, "neighbor");
      const workspaceDir = path.join(args.baseDir, ".axm");
      yield* fs.makeDirectory(workspaceDir);
      yield* fs.makeDirectory(neighbor);
      yield* fs.makeDirectory(args.targetDir, { recursive: true });
      yield* fs.symlink(source, target);
      let replaced = false;
      const port = {
        ...fs,
        lstat: (file: string) =>
          Effect.gen(function* () {
            const actual = yield* fs.lstat(file);
            if (file === source && !replaced) {
              replaced = true;
              yield* fs.rename(target, target + "-selected");
              yield* fs.symlink(neighbor, target);
            }
            return actual;
          }),
      };
      const result = yield* runWorkspaceTransaction({
        claimDefaultTargets: false,
        targets: [],
        transition: removeSkillAgentArtifact(args),
        validate: () => Effect.void,
      }).pipe(
        Effect.provide(
          WorkspaceTransactionScopeTest({
            workspaceDir,
            settingsPath: path.join(args.baseDir, "axm.json"),
            lockPath: path.join(args.baseDir, "axm.lock"),
          }),
        ),
        Effect.provideService(FileSystem.FileSystem, port),
        Effect.result,
      );
      expect(replaced).toBe(true);
      expect(yield* fs.readLink(target + "-selected")).toBe(source);
      expect(yield* fs.readLink(target)).toBe(neighbor);
      expect(result._tag).toBe("Failure");
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("removes an owned directory link without removing its canonical skill", () =>
    Effect.gen(function* () {
      const { fs, path, source, target, args } = yield* fixture;
      yield* fs.makeDirectory(args.targetDir, { recursive: true });
      yield* fs.symlink(source, target);
      yield* removeSkillAgentArtifact(args);
      expect(yield* fs.exists(target)).toBe(false);
      expect(yield* fs.readFileString(path.join(source, "SKILL.md"))).toBe(
        "# Source must survive\n",
      );
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("does not self-copy through a parent-directory alias", () =>
    Effect.gen(function* () {
      const { fs, path, source, args } = yield* fixture;
      const alias = path.join(args.baseDir, "alias");
      yield* fs.symlink(path.dirname(source), alias);
      yield* ensureSkillAgentArtifact({ ...args, targetDir: alias });
      expect(yield* fs.readFileString(path.join(source, "SKILL.md"))).toBe(
        "# Source must survive\n",
      );
      expect(yield* fs.readDirectory(source)).toEqual(["SKILL.md"]);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("never upgrades a chained foreign link into deletion ownership", () =>
    Effect.gen(function* () {
      const { fs, path, source, target, args } = yield* fixture;
      const intermediate = path.join(args.baseDir, "foreign");
      yield* fs.symlink(source, intermediate);
      yield* fs.makeDirectory(args.targetDir, { recursive: true });
      yield* fs.symlink(intermediate, target);
      const result = yield* ensureSkillAgentArtifact(args).pipe(Effect.flip);
      expect(result._tag).toBe("SkillMaterializationFailed");
      yield* removeSkillAgentArtifact(args);
      expect(yield* fs.readLink(target)).toBe(intermediate);
      expect(yield* fs.readFileString(path.join(source, "SKILL.md"))).toBe(
        "# Source must survive\n",
      );
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("does not fall back to a copy after a denied link", () =>
    Effect.gen(function* () {
      const { fs, target, args } = yield* fixture;
      const denied = {
        ...fs,
        symlink: () =>
          Effect.fail(
            PlatformError.systemError({
              _tag: "Unknown",
              module: "FileSystem",
              method: "symlink",
              cause: { code: "EACCES" },
            }),
          ),
      } satisfies FileSystem.FileSystem;
      const result = yield* ensureSkillAgentArtifact(args).pipe(
        Effect.provideService(FileSystem.FileSystem, denied),
        Effect.flip,
      );
      expect(result._tag).toBe("SkillMaterializationFailed");
      expect(yield* fs.exists(target)).toBe(false);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("uses a bounded copy only for unsupported links and preserves foreign children", () =>
    Effect.gen(function* () {
      const { fs, path, source, target, args } = yield* fixture;
      const supportingFiles = [
        "README.md",
        "metadata.json",
        ".axm-copy.json",
        "_assets/template.txt",
        "scripts/run",
      ];
      for (const name of supportingFiles) {
        yield* fs.makeDirectory(path.dirname(path.join(source, name)), { recursive: true });
        yield* fs.writeFileString(path.join(source, name), `Original ${name}\n`);
      }
      yield* fs.chmod(path.join(source, "scripts/run"), 0o755);
      const unsupported = {
        ...fs,
        symlink: () =>
          Effect.fail(
            PlatformError.systemError({
              _tag: "Unknown",
              module: "FileSystem",
              method: "symlink",
              cause: { code: "ENOSYS" },
            }),
          ),
      } satisfies FileSystem.FileSystem;
      yield* ensureSkillAgentArtifact(args).pipe(
        Effect.provideService(FileSystem.FileSystem, unsupported),
      );
      for (const name of supportingFiles) {
        expect(yield* fs.readFileString(path.join(target, name))).toBe(`Original ${name}\n`);
      }
      expect((yield* fs.stat(path.join(target, "scripts/run"))).mode & 0o777).toBe(0o755);
      const receipt = yield* fs.readFileString(yield* copiedDirectoryReceiptPath(target));
      yield* fs.writeFileString(path.join(target, "personal.txt"), "Foreign\n");
      yield* ensureSkillAgentArtifact(args).pipe(
        Effect.provideService(FileSystem.FileSystem, unsupported),
      );
      expect(yield* fs.readFileString(yield* copiedDirectoryReceiptPath(target))).toBe(receipt);
      yield* fs.writeFileString(path.join(source, "SKILL.md"), "# Updated source\n");
      const refused = yield* ensureSkillAgentArtifact(args).pipe(
        Effect.provideService(FileSystem.FileSystem, unsupported),
        Effect.flip,
      );
      expect(refused._tag).toBe("SkillMaterializationFailed");
      expect(yield* fs.readFileString(yield* copiedDirectoryReceiptPath(target))).toBe(receipt);
      expect(yield* fs.readFileString(path.join(target, "SKILL.md"))).toBe(
        "# Source must survive\n",
      );
      yield* removeSkillAgentArtifact(args);
      expect(yield* fs.readFileString(path.join(target, "personal.txt"))).toBe("Foreign\n");
      expect(yield* fs.exists(path.join(target, "SKILL.md"))).toBe(false);
      expect(yield* fs.readFileString(path.join(source, "SKILL.md"))).toBe("# Updated source\n");
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("preserves an unowned native directory on install and removal", () =>
    Effect.gen(function* () {
      const { fs, path, target, args } = yield* fixture;
      yield* fs.makeDirectory(target, { recursive: true });
      yield* fs.writeFileString(path.join(target, "SKILL.md"), "# User\n");
      yield* ensureSkillAgentArtifact(args).pipe(Effect.flip);
      yield* removeSkillAgentArtifact(args);
      expect(yield* fs.readFileString(path.join(target, "SKILL.md"))).toBe("# User\n");
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );
  it.effect(
    "retains contained file and directory links through copied projection update and removal",
    () =>
      Effect.gen(function* () {
        const { fs, path, source, target, args } = yield* fixture;
        yield* fs.makeDirectory(path.join(source, "assets"));
        yield* fs.writeFileString(path.join(source, "assets/run"), "#!/bin/sh\necho original\n");
        yield* fs.chmod(path.join(source, "assets/run"), 0o755);
        yield* fs.symlink("assets/run", path.join(source, "run"));
        yield* fs.symlink(".", path.join(source, "self"));
        const unsupportedDirectoryProjection = {
          ...fs,
          symlink: (from: string, to: string) =>
            to === target
              ? Effect.fail(
                  PlatformError.systemError({
                    _tag: "Unknown",
                    module: "FileSystem",
                    method: "symlink",
                    cause: { code: "ENOSYS" },
                  }),
                )
              : fs.symlink(from, to),
        } satisfies FileSystem.FileSystem;
        const ensure = ensureSkillAgentArtifact(args).pipe(
          Effect.provideService(FileSystem.FileSystem, unsupportedDirectoryProjection),
        );
        yield* ensure;
        expect(yield* fs.readLink(path.join(target, "run"))).toBe("assets/run");
        expect(yield* fs.readLink(path.join(target, "self"))).toBe(".");
        expect((yield* fs.stat(path.join(target, "run"))).mode & 0o111).toBe(0o111);
        expect(yield* ensure).toBe("unchanged");
        yield* fs.writeFileString(path.join(source, "assets/run"), "#!/bin/sh\necho updated\n");
        yield* ensure;
        expect(yield* fs.readFileString(path.join(target, "run"))).toBe(
          "#!/bin/sh\necho updated\n",
        );
        expect(yield* fs.readLink(path.join(target, "self"))).toBe(".");
        yield* removeSkillAgentArtifact(args);
        expect(yield* fs.exists(target)).toBe(false);
        expect(yield* fs.exists(yield* copiedDirectoryReceiptPath(target))).toBe(false);
        expect(yield* fs.readLink(path.join(source, "run"))).toBe("assets/run");
        expect(yield* fs.readFileString(path.join(source, "run"))).toBe(
          "#!/bin/sh\necho updated\n",
        );
      }).pipe(
        Effect.scoped,
        Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
      ),
  );

  it.effect("accepts a previous source's unchanged copy for replacement", () =>
    Effect.gen(function* () {
      const { source, args, previous } = yield* previousSourceCopy;
      const inspection = yield* inspectSkillAgentArtifact({
        ...args,
        previousCanonicalSkillSrcPaths: [previous],
      });
      expect(inspection.state).toBe("ready");
      expect(inspection.source).toBe(yield* resolveNativeReferent(source));
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("refuses a copied file edited after the currency hash pass before any mutation", () =>
    Effect.gen(function* () {
      const { fs, path, source, target, args, receiptPath } = yield* fixture.pipe(
        Effect.flatMap((fixture) =>
          Effect.gen(function* () {
            const { fs, path, source, target } = fixture;
            yield* fs.makeDirectory(target, { recursive: true });
            for (const name of ["SKILL.md", "README.md"])
              yield* fs.writeFileString(path.join(target, name), `Copied ${name}\n`);
            yield* fs.writeFileString(path.join(source, "SKILL.md"), "Copied SKILL.md\n");
            yield* fs.writeFileString(path.join(source, "README.md"), "Copied README.md\n");
            const canonicalSource = yield* resolveNativeReferent(source);
            expect(Option.isSome(yield* captureCopiedDirectory(target, canonicalSource))).toBe(
              true,
            );
            yield* fs.writeFileString(path.join(source, "SKILL.md"), "Updated SKILL.md\n");
            return { ...fixture, receiptPath: yield* copiedDirectoryReceiptPath(target) };
          }),
        ),
      );
      const receipt = yield* fs.readFileString(receiptPath);
      const canonicalSource = yield* resolveNativeReferent(source);
      let edited = false;
      // The currency check hashes every copied file before it walks the source.
      const editDuringSourceWalk = {
        ...fs,
        readDirectory: (directory, options) =>
          directory === canonicalSource && !edited
            ? fs.writeFileString(path.join(target, "README.md"), "Foreign edit\n").pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    edited = true;
                  }),
                ),
                Effect.andThen(fs.readDirectory(directory, options)),
              )
            : fs.readDirectory(directory, options),
      } satisfies FileSystem.FileSystem;
      const refused = yield* ensureSkillAgentArtifact(args).pipe(
        Effect.provideService(FileSystem.FileSystem, editDuringSourceWalk),
        Effect.flip,
      );
      expect(edited).toBe(true);
      expect(refused).toMatchObject({
        _tag: "SkillMaterializationFailed",
        detail: `Preserved modified copied skill at ${target}`,
      });
      expect(yield* fs.readFileString(receiptPath)).toBe(receipt);
      expect(yield* fs.readFileString(path.join(target, "README.md"))).toBe("Foreign edit\n");
      expect(yield* fs.readFileString(path.join(target, "SKILL.md"))).toBe("Copied SKILL.md\n");
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("lets retirement refuse a copied root replaced after inspection", () =>
    Effect.gen(function* () {
      const { fs, path, target, args, previous, receiptPath } = yield* previousSourceCopy;
      const moved = path.join(args.baseDir, "moved-review");
      const receipt = yield* fs.readFileString(receiptPath);
      let receiptReads = 0;
      // Inspection reads the receipt for currency and for ownership; the next read is retirement's.
      const replaceBeforeRetirement = {
        ...fs,
        readFileString: (file, encoding) =>
          file === receiptPath && ++receiptReads === 3
            ? fs
                .rename(target, moved)
                .pipe(
                  Effect.andThen(fs.makeDirectory(target)),
                  Effect.andThen(
                    fs.writeFileString(path.join(target, "SKILL.md"), "Replacement\n"),
                  ),
                  Effect.andThen(fs.readFileString(file, encoding)),
                )
            : fs.readFileString(file, encoding),
      } satisfies FileSystem.FileSystem;
      const refused = yield* ensureSkillAgentArtifact({
        ...args,
        previousCanonicalSkillSrcPaths: [previous],
      }).pipe(Effect.provideService(FileSystem.FileSystem, replaceBeforeRetirement), Effect.flip);
      expect(receiptReads).toBe(3);
      expect(refused).toMatchObject({
        _tag: "SkillMaterializationFailed",
        detail: `Preserved modified copied skill at ${target}`,
      });
      expect(yield* fs.readFileString(receiptPath)).toBe(receipt);
      expect(yield* fs.readDirectory(target)).toEqual(["SKILL.md"]);
      expect(yield* fs.readFileString(path.join(target, "SKILL.md"))).toBe("Replacement\n");
      for (const name of previousCopiedFiles)
        expect(yield* fs.readFileString(path.join(moved, name))).toBe(`Previous ${name}\n`);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );
});

describe("Skill native inspection over its admitted entry", () => {
  it.effect("refuses a foreign link entry", () =>
    Effect.gen(function* () {
      const { fs, path, target, args } = yield* fixture;
      const foreign = path.join(args.baseDir, "foreign", "review");
      yield* fs.makeDirectory(foreign, { recursive: true });
      yield* fs.makeDirectory(args.targetDir, { recursive: true });
      yield* fs.symlink(foreign, target);
      const inspection = yield* inspectSkillAgentArtifact(args).pipe(Effect.result);
      expect(inspection).toMatchObject({
        _tag: "Failure",
        failure: { _tag: "SkillMaterializationFailed" },
      });
      expect(yield* fs.readLink(target)).toBe(foreign);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );
});

describe("Skill native removal over several candidate sources", () => {
  /** Two candidate canonical sources beside the fixture, each a real skill directory. */
  const candidates = Effect.gen(function* () {
    const context = yield* fixture;
    const { fs, path, args } = context;
    const first = path.join(args.baseDir, "first", "review");
    const second = path.join(args.baseDir, "second", "review");
    for (const directory of [first, second]) {
      yield* fs.makeDirectory(directory, { recursive: true });
      yield* fs.writeFileString(path.join(directory, "SKILL.md"), "# Candidate\n");
    }
    yield* fs.makeDirectory(args.targetDir, { recursive: true });
    const removal = removeSkillAgentArtifactForSources({
      targetDir: args.targetDir,
      sanitizedName: args.sanitizedName,
      canonicalSkillSrcPaths: [first, second],
      baseDir: args.baseDir,
      nativeRoots: args.nativeRoots,
    });
    return { ...context, first, second, removal };
  });

  it.effect("removes a copy owned by its second source", () =>
    Effect.gen(function* () {
      const { fs, path, target, second, removal } = yield* candidates;
      yield* fs.makeDirectory(target);
      yield* fs.writeFileString(path.join(target, "SKILL.md"), "# Candidate\n");
      const owner = yield* resolveNativeReferent(second);
      expect(Option.isSome(yield* captureCopiedDirectory(target, owner))).toBe(true);
      yield* removal;
      expect(yield* fs.exists(target)).toBe(false);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("removes a link owned by its second source and keeps that source", () =>
    Effect.gen(function* () {
      const { fs, target, second, removal } = yield* candidates;
      yield* fs.symlink(second, target);
      yield* removal;
      expect(yield* fs.exists(target)).toBe(false);
      expect(yield* fs.exists(second)).toBe(true);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );
});

const REGISTRY = decodeRegistryEndpointSync("https://registry.example.test");

const ACCEPTED_INTEGRITY = "sha512-archive";

const registrySkillRef = (owner: string, name: string): RegistrySkillRef => ({
  type: "skill",
  refType: "registry",
  owner: handle(owner),
  name: extensionName(name),
  version: exactVersion("1.0.0"),
  integrity: Option.some(ACCEPTED_INTEGRITY),
  publisherBindingId: "binding-1",
  packages: [],
  source: { type: "registry", name: "example", location: REGISTRY, owner: Option.none() },
  skill: { name: extensionName(name), description: Option.none(), metadata: Option.none() },
});

/** Registry package bytes: a manifest and the skill payload under `src`. */
const writeRegistryPackage = (root: string, owner: string, name: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    yield* fs.makeDirectory(path.join(root, "src"), { recursive: true });
    yield* fs.writeFileString(
      path.join(root, "skill.json"),
      JSON.stringify({ owner, type: "skill", name, version: "1.0.0" }),
    );
    yield* fs.writeFileString(
      path.join(root, "src", "SKILL.md"),
      `---\nname: ${name}\ndescription: ${name} skill\n---\n\nUse ${name}.\n`,
    );
  });

/** A workspace whose Registry canonical tree for `owner/name` matches its accepted lock entry. */
const acceptedRegistryTree = (owner: string, name: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const baseDir = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
    const layout = yield* resolveProjectWorkspaceLayout(makeAbsolutePath(path, baseDir), {
      agents: [],
    });
    const ref = registrySkillRef(owner, name);
    const { canonicalPath } = computeSkillPathsForLayout(path.join, layout, ref, name);
    yield* writeRegistryPackage(canonicalPath, owner, name);
    const reuse: CanonicalReuseContext = {
      force: false,
      accepted: Option.some({
        source: { type: "registry", url: REGISTRY },
        identity: { owner: handle(owner), name: extensionName(name) },
        resolved: {
          version: exactVersion("1.0.0"),
          integrity: ACCEPTED_INTEGRITY,
          publisherBindingId: "binding-1",
        },
        treeIntegrity: yield* computeMaterializedTreeIntegrity(canonicalPath),
      }),
    };
    return { baseDir, layout, ref, canonicalPath, reuse };
  });

const RegistryMaterializationTest = Layer.mergeAll(
  NativeWriteAuthorityPermissive,
  Layer.provideMerge(RegistryTransportTest(OfflineHttpClient), NativePlatformTest),
);

describe("Registry skill canonical materialization", () => {
  it.effect("still refuses incompatible official bytes in a reused accepted tree", () =>
    Effect.gen(function* () {
      const { baseDir, layout, ref, canonicalPath, reuse } = yield* acceptedRegistryTree(
        "@agentxm",
        "axm",
      );
      const before = yield* computeMaterializedTreeIntegrity(canonicalPath);
      const refused = yield* materializeSkillCanonical({
        ref,
        sanitizedName: "axm",
        baseDir,
        layout,
        reuse,
      }).pipe(Effect.flip);

      expect(refused).toMatchObject({
        _tag: "AxmSkillIncompatible",
        compatibility: {
          status: "incompatible",
          reasonCode: "cli-version-unavailable",
        },
      });
      expect(yield* computeMaterializedTreeIntegrity(canonicalPath)).toBe(before);
    }).pipe(Effect.scoped, Effect.provide(RegistryMaterializationTest)),
  );
});
