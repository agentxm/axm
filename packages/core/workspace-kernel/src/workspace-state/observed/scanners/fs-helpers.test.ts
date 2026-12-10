import * as Option from "effect/Option";
import { CanonicalNativePath, resolveNativeReferent } from "../../../locations/index.js";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import { makeScannerFileSystem, SCANNER_IO_CONCURRENCY } from "./fs-helpers.js";

describe("makeScannerFileSystem", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "scanner-fs-test-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect.each(["selected", "foreign"] as const)(
    "the concurrency-limited native scanner preserves the physical resolver's authority: %s",
    (mode) =>
      Effect.gen(function* () {
        const host = yield* FileSystem.FileSystem;
        const target = yield* host.realPath(tempDir);
        let fallbacks = 0;
        const source = {
          ...host,
          realPath: (file: string) =>
            Effect.sync(() => {
              fallbacks++;
            }).pipe(Effect.andThen(host.realPath(file))),
        };
        const resolved: string[] = [];
        const canonical = Object.assign(
          (file: string) =>
            Effect.gen(function* () {
              expect(
                Option.getOrUndefined(yield* Effect.serviceOption(FileSystem.FileSystem)),
              ).toBe(source);
              resolved.push(file);
              return file;
            }),
          { fileSystem: mode === "selected" ? source : host },
        );
        const bounded = yield* makeScannerFileSystem(source).pipe(
          Effect.provideService(CanonicalNativePath, canonical),
        );
        expect(
          yield* resolveNativeReferent(target).pipe(
            Effect.provideService(FileSystem.FileSystem, bounded),
            Effect.provideService(CanonicalNativePath, bounded.canonicalPath),
          ),
        ).toBe(target);
        expect(resolved).toEqual(mode === "selected" ? [target] : []);
        expect(fallbacks).toBe(mode === "selected" ? 0 : 1);
      }).pipe(Effect.provide(NodeServices.layer)),
  );
  it.effect("shares one filesystem allowance across nested scans of different roots", () => {
    const roots = ["first", "second"].map((root) =>
      Array.from({ length: 12 }, (_, index) => {
        const location = path.join(tempDir, root, `item-${index}`);
        fs.mkdirSync(location, { recursive: true });
        return location;
      }),
    );

    return Effect.gen(function* () {
      const fsService = yield* FileSystem.FileSystem;
      const reachedCapacity = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      let active = 0;
      let maximum = 0;
      const observed: FileSystem.FileSystem = {
        ...fsService,
        stat: (location) =>
          Effect.sync(() => {
            active++;
            maximum = Math.max(maximum, active);
          }).pipe(
            Effect.flatMap(() =>
              active === SCANNER_IO_CONCURRENCY
                ? Deferred.succeed(reachedCapacity, undefined)
                : Effect.void,
            ),
            Effect.andThen(Deferred.await(release)),
            Effect.andThen(fsService.stat(location)),
            Effect.ensuring(
              Effect.sync(() => {
                active--;
              }),
            ),
          ),
      };
      const bounded = yield* makeScannerFileSystem(observed);
      const scan = Effect.all(
        roots.map((locations) =>
          Effect.all(
            locations.map((location) => bounded.stat(location)),
            { concurrency: "unbounded" },
          ),
        ),
        { concurrency: "unbounded" },
      );
      const fiber = yield* Effect.forkChild(scan);
      yield* Deferred.await(reachedCapacity);
      yield* Deferred.succeed(release, undefined);
      const scanned = yield* Fiber.join(fiber);
      expect(
        scanned.map((infos) => infos.filter((info) => info.type === "Directory").length),
      ).toEqual([12, 12]);
      expect(maximum).toBe(SCANNER_IO_CONCURRENCY);
    }).pipe(Effect.provide(NodeServices.layer));
  });

  it.effect("shares the allowance between entry listings and lstat", () => {
    const locations = Array.from({ length: 12 }, (_, index) => {
      const location = path.join(tempDir, `item-${index}`);
      fs.mkdirSync(location, { recursive: true });
      return location;
    });

    return Effect.gen(function* () {
      const fsService = yield* FileSystem.FileSystem;
      const reachedCapacity = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      let active = 0;
      let maximum = 0;
      const gated = <A, E>(call: Effect.Effect<A, E>) =>
        Effect.sync(() => {
          active++;
          maximum = Math.max(maximum, active);
        }).pipe(
          Effect.flatMap(() =>
            active === SCANNER_IO_CONCURRENCY
              ? Deferred.succeed(reachedCapacity, undefined)
              : Effect.void,
          ),
          Effect.andThen(Deferred.await(release)),
          Effect.andThen(call),
          Effect.ensuring(
            Effect.sync(() => {
              active--;
            }),
          ),
        );
      const observed: FileSystem.FileSystem = {
        ...fsService,
        lstat: (location) => gated(fsService.lstat(location)),
        readDirectoryEntries: (location) => gated(fsService.readDirectoryEntries(location)),
      };
      const bounded = yield* makeScannerFileSystem(observed);
      // Each kind alone stays below the allowance and both together exceed
      // it, so one unbounded kind would carry the total past it.
      const scan = Effect.all(
        locations.flatMap((location) => [
          Effect.asVoid(bounded.lstat(location)),
          Effect.asVoid(bounded.readDirectoryEntries(location)),
        ]),
        { concurrency: "unbounded" },
      );
      const fiber = yield* Effect.forkChild(scan);
      yield* Deferred.await(reachedCapacity);
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(fiber);
      expect(maximum).toBe(SCANNER_IO_CONCURRENCY);
    }).pipe(Effect.provide(NodeServices.layer));
  });
});
