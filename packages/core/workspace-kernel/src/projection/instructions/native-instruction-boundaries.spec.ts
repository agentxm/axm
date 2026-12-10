import { NativePlatformTest } from "../../locations/testing.js";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Deferred from "effect/Deferred";
import * as Fiber from "effect/Fiber";
import {
  observeInstructionProjection,
  probeSymlinkSupport,
  syncInstructions,
  withInstructionRowChanges,
  type InstructionProjectionRows,
} from "../index.js";
import { applyInstructionProjection } from "../testing.js";

export const specification = defineSpecification({
  requirement: "workspace/instructions/respects-native-authority-and-observation",
  title: "Instruction projections remain within their observed native authority",
  statement:
    "AXM shall bound instruction reads and mutations to the selected native authority, prove immediate alias ownership, and preserve changes made after its observation.",
  class: "functional",
  role: "supporting",
  goals: ["agent-interoperability", "workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "Real filesystem aliases and foreign edits expose unsafe native instruction reads and writes.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});
const NO_ROWS: InstructionProjectionRows = new Map();
const config = { fileName: "AGENTS.md", gitignoreAliases: true };

describe("native instruction boundaries", () => {
  it.effect("uses the authored project instructions directly for FX and Muse Code", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const source = path.join(root, "AGENTS.md");
      yield* fs.writeFileString(source, "# Workspace instructions\nPreserve this content.\n");
      const args = {
        workspaceRoot: root,
        scope: "project" as const,
        configuredAgents: ["fx", "muse-code"],
        eligibleAgentIds: ["fx", "muse-code"],
        config,
        symlinkSupported: true,
        dryRun: false,
        rows: NO_ROWS,
      };
      const installed = yield* syncInstructions(args);
      expect(installed.snapshot.status.items).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            agentId: "fx",
            targetFile: source,
            mechanism: "native",
            health: "ok",
          }),
          expect.objectContaining({
            agentId: "muse-code",
            targetFile: source,
            mechanism: "native",
            health: "ok",
          }),
        ]),
      );
      yield* syncInstructions(args);
      yield* syncInstructions({ ...args, configuredAgents: [], eligibleAgentIds: [] });
      expect(yield* fs.readFileString(source)).toBe(
        "# Workspace instructions\nPreserve this content.\n",
      );
      expect(yield* fs.readDirectory(root)).not.toContain(".fx");
      expect(yield* fs.readDirectory(root)).not.toContain(".muse");
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("retires all probe scratch after overlapping observations finish", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const firstEntered = yield* Deferred.make<void>();
      const secondEntered = yield* Deferred.make<void>();
      const releaseFirst = yield* Deferred.make<void>();
      const releaseSecond = yield* Deferred.make<void>();
      const reads = yield* Ref.make(0);
      const probe = probeSymlinkSupport(root).pipe(
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          readFileString: (target, encoding) =>
            Effect.gen(function* () {
              if (path.basename(target).endsWith(".link")) {
                const ordinal = yield* Ref.updateAndGet(reads, (count) => count + 1);
                yield* Deferred.succeed(ordinal === 1 ? firstEntered : secondEntered, undefined);
                yield* Deferred.await(ordinal === 1 ? releaseFirst : releaseSecond);
              }
              return yield* fs.readFileString(target, encoding);
            }),
        }),
      );
      const first = yield* probe.pipe(Effect.forkChild);
      yield* Deferred.await(firstEntered);
      const second = yield* probe.pipe(Effect.forkChild);
      yield* Deferred.await(secondEntered);
      yield* Deferred.succeed(releaseFirst, undefined);
      const firstSupported = yield* Fiber.join(first);
      yield* Deferred.succeed(releaseSecond, undefined);
      const secondSupported = yield* Fiber.join(second);
      expect(firstSupported).toBe(true);
      expect(secondSupported).toBe(true);
      expect(yield* fs.readDirectory(root)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("preserves a runtime directory another writer creates during probing", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const runtime = path.join(root, ".axm");
      const injected = yield* Ref.make(false);
      const result = yield* probeSymlinkSupport(root).pipe(
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          symlink: (spelling, link) =>
            Effect.gen(function* () {
              if (!(yield* Ref.get(injected))) {
                yield* Ref.set(injected, true);
                yield* fs.makeDirectory(runtime);
              }
              return yield* fs.symlink(spelling, link);
            }),
        }),
      );
      expect(result).toBe(true);
      expect(yield* fs.exists(runtime)).toBe(true);
      expect(yield* fs.readDirectory(runtime)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("preserves a competing file occupying a proposed probe target", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      const fileSystem = {
        ...fs,
        writeFileString: (file, content, options) =>
          Effect.gen(function* () {
            yield* fs.writeFileString(file, "other writer");
            return yield* fs.writeFileString(file, content, options);
          }),
      } satisfies FileSystem.FileSystem;
      expect(
        yield* probeSymlinkSupport(root).pipe(
          Effect.provideService(FileSystem.FileSystem, fileSystem),
        ),
      ).toBe(false);
      const remaining = yield* fs.readDirectory(root);
      expect(remaining).toHaveLength(1);
      const path = yield* Path.Path;
      for (const entry of remaining)
        expect(yield* fs.readFileString(path.join(root, entry))).toBe("other writer");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "retains a replaced probe target with identical bytes and a redirected probe link",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const fileSystem = {
          ...fs,
          readFileString: (file, encoding) =>
            Effect.gen(function* () {
              const content = yield* fs.readFileString(file, encoding);
              if (file.endsWith(".link")) {
                const target = path.join(root, yield* fs.readLink(file));
                yield* fs.rename(target, path.join(root, "original"));
                yield* fs.writeFileString(target, content);
                yield* fs.remove(file);
                yield* fs.symlink("original", file);
              }
              return content;
            }),
        } satisfies FileSystem.FileSystem;
        expect(
          yield* probeSymlinkSupport(root).pipe(
            Effect.provideService(FileSystem.FileSystem, fileSystem),
          ),
        ).toBe(true);
        const remaining = yield* fs.readDirectory(root);
        expect(remaining).toEqual(
          expect.arrayContaining([
            "original",
            expect.stringMatching(/\.link$/u),
            expect.stringMatching(/\.target$/u),
          ]),
        );
        const original = yield* fs.readFileString(path.join(root, "original"));
        for (const entry of remaining) {
          if (entry.endsWith(".link"))
            expect(yield* fs.readLink(path.join(root, entry))).toBe("original");
          if (entry.endsWith(".target"))
            expect(yield* fs.readFileString(path.join(root, entry))).toBe(original);
        }
      }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("retains a competing probe link with the same spelling", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const kept = path.join(root, "original-link");
      const fileSystem = {
        ...fs,
        readFileString: (file, encoding) =>
          Effect.gen(function* () {
            const content = yield* fs.readFileString(file, encoding);
            if (file.endsWith(".link")) {
              const spelling = yield* fs.readLink(file);
              yield* fs.rename(file, kept);
              yield* fs.symlink(spelling, file);
            }
            return content;
          }),
      } satisfies FileSystem.FileSystem;
      expect(
        yield* probeSymlinkSupport(root).pipe(
          Effect.provideService(FileSystem.FileSystem, fileSystem),
        ),
      ).toBe(true);
      const remaining = yield* fs.readDirectory(root);
      expect(remaining).toEqual(
        expect.arrayContaining(["original-link", expect.stringMatching(/\.link$/u)]),
      );
      const spelling = yield* fs.readLink(kept);
      for (const entry of remaining)
        expect(yield* fs.readLink(path.join(root, entry))).toBe(spelling);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("cleans the uniquely addressed probe on a port without link inode identity", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      const fileSystem = {
        ...fs,
        lstat: (file) =>
          fs
            .lstat(file)
            .pipe(
              Effect.map((info) =>
                file.endsWith(".link") ? { ...info, ino: Option.none() } : info,
              ),
            ),
      } satisfies FileSystem.FileSystem;
      expect(
        yield* probeSymlinkSupport(root).pipe(
          Effect.provideService(FileSystem.FileSystem, fileSystem),
        ),
      ).toBe(true);
      expect(yield* fs.readDirectory(root)).toEqual([]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );

  it.effect("does not read a source link that leaves the selected workspace", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const outside = yield* fs.makeTempDirectoryScoped();
      const source = path.join(root, "AGENTS.md");
      const foreign = path.join(outside, "private.md");
      yield* fs.writeFileString(foreign, "foreign content");
      yield* fs.symlink(foreign, source);
      const reads = yield* Ref.make<ReadonlyArray<string>>([]);
      const boundedObservation = observeInstructionProjection({
        rows: NO_ROWS,
        workspaceRoot: root,
        scope: "project",
        configuredAgents: ["claude-code"],
        config,
        symlinkSupported: true,
      });
      const snapshot = yield* boundedObservation.pipe(
        Effect.provideService(FileSystem.FileSystem, {
          ...fs,
          readFileString: (file, encoding) =>
            Ref.update(reads, (current) => [...current, file]).pipe(
              Effect.andThen(fs.readFileString(file, encoding)),
            ),
        }),
      );
      expect(yield* Ref.get(reads)).not.toContain(source);
      expect(yield* Ref.get(reads)).not.toContain(foreign);
      expect(snapshot.status.missingSources).toContain(source);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("refuses an external gitignore referent before creating native aliases", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const outside = yield* fs.makeTempDirectoryScoped();
      yield* fs.makeDirectory(path.join(root, ".git"));
      yield* fs.writeFileString(path.join(root, "AGENTS.md"), "source\n");
      const foreign = path.join(outside, "ignore");
      yield* fs.writeFileString(foreign, "foreign\n");
      yield* fs.symlink(foreign, path.join(root, ".gitignore"));
      const result = yield* syncInstructions({
        rows: NO_ROWS,
        workspaceRoot: root,
        scope: "project",
        configuredAgents: ["claude-code"],
        config,
        symlinkSupported: true,
        dryRun: false,
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.exists(path.join(root, "CLAUDE.md"))).toBe(false);
      expect(yield* fs.readFileString(foreign)).toBe("foreign\n");
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("does not claim an indirect stale alias through another link", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      yield* fs.writeFileString(path.join(root, "source.md"), "source\n");
      yield* fs.symlink("source.md", path.join(root, "AGENTS.md"));
      yield* fs.symlink("AGENTS.md", path.join(root, "CLAUDE.md"));
      const snapshot = yield* observeInstructionProjection({
        rows: NO_ROWS,
        workspaceRoot: root,
        scope: "project",
        configuredAgents: [],
        config,
        symlinkSupported: true,
      });
      expect(snapshot.status.staleTargets).toEqual([]);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );

  it.effect("preserves a copy edit made after the projection snapshot", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const source = path.join(root, "AGENTS.md");
      const target = path.join(root, "CLAUDE.md");
      const args = {
        workspaceRoot: root,
        scope: "project" as const,
        configuredAgents: ["claude-code"],
        config,
        symlinkSupported: false,
      };
      yield* fs.writeFileString(source, "old source\n");
      const first = yield* syncInstructions({ ...args, rows: NO_ROWS, dryRun: false });
      yield* fs.writeFileString(source, "new source\n");
      const snapshot = yield* observeInstructionProjection({
        ...args,
        rows: withInstructionRowChanges(NO_ROWS, first.rowChanges),
      });
      const foreign = `${yield* fs.readFileString(target)}\nforeign note\n`;
      yield* fs.writeFileString(target, foreign);
      const result = yield* applyInstructionProjection({
        workspaceRoot: root,
        config,
        snapshot,
        dryRun: false,
      }).pipe(Effect.result);
      expect(result._tag).toBe("Failure");
      expect(yield* fs.readFileString(target)).toBe(foreign);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );
  it.effect("refuses to probe symlinks through an external runtime directory", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.makeTempDirectoryScoped();
      const outside = yield* fs.makeTempDirectoryScoped();
      yield* fs.symlink(outside, path.join(root, ".axm"));
      yield* observeInstructionProjection({
        rows: NO_ROWS,
        workspaceRoot: root,
        scope: "project",
        configuredAgents: [],
        config,
      });
      expect(yield* fs.readDirectory(outside)).toEqual([]);
    }).pipe(
      Effect.scoped,
      Effect.provide(Layer.merge(NativeWriteAuthorityPermissive, NativePlatformTest)),
    ),
  );
});
