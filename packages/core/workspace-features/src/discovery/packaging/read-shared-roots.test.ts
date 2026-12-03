import {
  makeMemoryFileSystem,
  makeRecordingFileSystem,
  withoutNativeIo,
} from "@agentxm/test-support";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import { PackageTypeSchema } from "@agentxm/extension-model/unstable/packaging/package-type";
import { PackageUrlPartsSchema } from "@agentxm/extension-model/unstable/packaging/package-url";
import { cargoReader } from "./cargo.js";
import type { DetectedPackage } from "./types.js";

const decodeType = Schema.decodeUnknownSync(PackageTypeSchema);
const makePurl = Schema.decodeUnknownSync(PackageUrlPartsSchema);
const names = ["alpha", "beta", "gamma"] as const;

const detected = (type: string, name: string, source: string): DetectedPackage => ({
  purl: makePurl({ type, name, version: "1.0.0" }),
  type: decodeType(type),
  source,
});

describe("a prepared package read", () => {
  it.effect("still serves a package whose sibling was interrupted during the shared listing", () =>
    Effect.gen(function* () {
      const memory = makeMemoryFileSystem();
      const index = "/cargo/registry/src/index.crates.io";
      for (const name of names) {
        yield* memory.fileSystem.makeDirectory(`${index}/${name}-1.0.0`, { recursive: true });
        yield* memory.fileSystem.writeFileString(
          `${index}/${name}-1.0.0/Cargo.toml`,
          `[package]\nname = "${name}"\n\n[package.metadata]\nagentExtensions = [{ ref = "@acme/skills/${name}" }]\n`,
        );
      }
      const recorder = makeRecordingFileSystem(memory.fileSystem);
      const entered = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const gated: FileSystem.FileSystem = {
        ...recorder.fileSystem,
        readDirectory: (path, options) =>
          path === "/cargo/registry/src"
            ? Deferred.succeed(entered, undefined).pipe(
                Effect.andThen(Deferred.await(release)),
                Effect.andThen(recorder.fileSystem.readDirectory(path, options)),
              )
            : recorder.fileSystem.readDirectory(path, options),
      };
      const prepare = cargoReader.prepare;
      if (prepare === undefined) return yield* Effect.die("cargo reads share their roots");
      const read = yield* prepare;
      const [first, second] = names;
      const outcome = yield* Effect.gen(function* () {
        const interrupted = yield* Effect.forkChild(
          read(detected("cargo", first, "/project/Cargo.toml")),
          { startImmediately: true },
        );
        yield* Deferred.await(entered);
        const sibling = yield* Effect.forkChild(
          read(detected("cargo", second, "/project/Cargo.toml")),
          { startImmediately: true },
        );
        yield* Fiber.interrupt(interrupted);
        yield* Deferred.succeed(release, undefined);
        return {
          interrupted: yield* Fiber.await(interrupted),
          sibling: yield* Fiber.join(sibling),
        };
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            Layer.succeed(FileSystem.FileSystem, gated),
            Path.layer,
            ConfigProvider.layer(ConfigProvider.fromEnv({ env: { CARGO_HOME: "/cargo" } })),
          ),
        ),
      );
      expect(Exit.hasInterrupts(outcome.interrupted)).toBe(true);
      expect(Option.map(outcome.sibling, (refs) => refs.map((entry) => entry.ref))).toEqual(
        Option.some([`@acme/skills/${second}`]),
      );
      expect(recorder.recording.counts("/cargo/registry/src")).toEqual({ readDirectory: 1 });
    }).pipe(withoutNativeIo),
  );
});
