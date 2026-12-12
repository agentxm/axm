import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { authoringTypeFor, writeAuthoringPackage } from "../test-support/authoring-packages.js";
import { ForkExtension } from "./fork-extension.js";
import { expect, it } from "@effect/vitest";
import * as nodeFs from "node:fs";
import * as path from "node:path";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Scope from "effect/Scope";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import { FileSystemRecorder } from "@agentxm/test-support";
import {
  prepareWorkspaceRead,
  WorkspaceOperations,
} from "@agentxm/workspace-kernel/workspace-state";
import { makeAuthoringWorkspace } from "../test-support/authoring-workspace.js";
import { recordingAuthoringWorkspaceLayer } from "../test-support/recording-authoring-workspace.js";

it.effect(
  "private package staging leaves selected facts shared, refuses escaped bytes and releases its files",
  () =>
    Effect.gen(function* () {
      const data = makeAuthoringWorkspace();
      yield* Effect.addFinalizer(() => Effect.sync(data.cleanup));
      // A runner can place its scratch directory under the OS home. This
      // case needs staging outside both selected roots to preserve the read.
      const home = yield* FileSystem.FileSystem.pipe(
        Effect.flatMap((fs) => fs.makeTempDirectoryScoped()),
        Effect.provide(NodeFileSystem.layer),
      );
      const selected = path.join(data.root, "source.md");
      data.write("source.md", "selected");
      const check = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const recorder = yield* FileSystemRecorder;
        const operations = yield* WorkspaceOperations;
        expect(yield* fs.readFileString(selected)).toBe("selected");
        const temporary = yield* Effect.scoped(
          operations.stagePackage(
            (directory) =>
              Effect.gen(function* () {
                const stage = yield* FileSystem.FileSystem;
                const output = path.join(directory, "staged.md");
                yield* stage.writeFileString(output, "staged");
                expect(yield* stage.readFileString(output)).toBe("staged");
                for (const name of ["symlink", "hardlink"]) {
                  const entry = path.join(directory, name);
                  if (name === "symlink") nodeFs.symlinkSync(selected, entry);
                  else nodeFs.linkSync(selected, entry);
                  expect(
                    (yield* stage.writeFileString(entry, "overwritten").pipe(Effect.result))._tag,
                  ).toBe("Failure");
                }
                expect(
                  (yield* stage.writeFileString(selected, "overwritten").pipe(Effect.result))._tag,
                ).toBe("Failure");
                return directory;
              }),
            (error) => error,
          ),
        );
        expect(nodeFs.existsSync(temporary)).toBe(false);
        expect(yield* fs.readFileString(selected)).toBe("selected");
        expect(recorder.contentReads(selected)).toBe(1);
        expect(data.read("source.md")).toBe("selected");
      });
      yield* prepareWorkspaceRead(check, "observations").pipe(
        Effect.provide(
          Layer.provideMerge(
            recordingAuthoringWorkspaceLayer(data),
            ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: home } })),
          ),
        ),
      );
    }),
);

it.effect(
  "a host allocating scratch inside the selected project invalidates its directory membership",
  () =>
    Effect.gen(function* () {
      const data = makeAuthoringWorkspace();
      yield* Effect.addFinalizer(() => Effect.sync(data.cleanup));
      const host = Layer.effect(
        FileSystem.FileSystem,
        Effect.gen(function* () {
          const native = yield* FileSystem.FileSystem;
          return FileSystem.make({
            ...native,
            makeTempDirectoryScoped: (options) =>
              native.makeTempDirectoryScoped(
                options?.prefix === "axm-package-" ? { ...options, directory: data.root } : options,
              ),
          });
        }),
      ).pipe(Layer.provide(NodeFileSystem.layer));
      const operation = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const operations = yield* WorkspaceOperations;
        const initial = yield* fs.readDirectory(data.root);
        const name = yield* Effect.scoped(
          Effect.gen(function* () {
            const dir = yield* operations.stagePackage(
              (directory) => Effect.succeed(directory),
              (error) => error,
            );
            const name = path.basename(dir);
            expect(initial).not.toContain(name);
            expect(yield* fs.readDirectory(data.root)).toContain(name);
            return name;
          }),
        );
        expect(yield* fs.readDirectory(data.root)).not.toContain(name);
        // A later query can outlive the narrower package lifetime: its reader
        // has already observed the real temporary child when cleanup happens.
        const lifetime = yield* Scope.make();
        yield* Effect.addFinalizer(() => Scope.close(lifetime, Exit.void));
        const second = yield* operations
          .stagePackage(
            (directory) => Effect.succeed(path.basename(directory)),
            (error) => error,
          )
          .pipe(Effect.provideService(Scope.Scope, lifetime));
        yield* operations.query(
          Effect.gen(function* () {
            const next = yield* FileSystem.FileSystem;
            expect(yield* next.readDirectory(data.root)).toContain(second);
            yield* Scope.close(lifetime, Exit.void);
            expect(yield* next.readDirectory(data.root)).not.toContain(second);
          }),
        );
      });
      yield* prepareWorkspaceRead(operation, "observations").pipe(
        Effect.provide(recordingAuthoringWorkspaceLayer(data, host)),
      );
    }),
);

it.effect("fork refuses an identity changed between package selection and private staging", () =>
  Effect.gen(function* () {
    const data = makeAuthoringWorkspace({ owner: "@acme", agents: [] });
    yield* Effect.addFinalizer(() => Effect.sync(data.cleanup));
    const source = writeAuthoringPackage(data.root, authoringTypeFor("skill"), "original");
    const manifest = path.join(source, "skill.json");
    let reads = 0;
    const host = Layer.effect(
      FileSystem.FileSystem,
      Effect.gen(function* () {
        const native = yield* FileSystem.FileSystem;
        return FileSystem.make({
          ...native,
          readFile: (name) =>
            native.readFile(name).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (name === manifest && ++reads === 1) {
                    const text = nodeFs.readFileSync(manifest, "utf8");
                    nodeFs.writeFileSync(manifest, text.replace('"original"', '"replaced"'));
                  }
                }),
              ),
            ),
        });
      }),
    ).pipe(Layer.provide(NodeFileSystem.layer));
    const error = yield* ForkExtension.prepare({
      source,
      target: "@acme/skills/copied",
      from: Option.none(),
      enable: false,
      nonInteractive: true,
    }).pipe(Effect.flip, Effect.provide(recordingAuthoringWorkspaceLayer(data, host)));
    expect(error).toMatchObject({ _tag: "ForkPackageConflict" });
    expect(reads).toBe(2);
    expect(data.exists("skills/copied")).toBe(false);
    expect(nodeFs.readFileSync(manifest, "utf8")).toContain('"replaced"');
  }),
);
