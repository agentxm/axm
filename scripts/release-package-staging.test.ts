import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { withReleaseFileSnapshots } from "./release-package-staging.js";

describe("preview package source restoration", () => {
  for (const outcome of ["success", "interruption"] as const) {
    it.effect(`restores every authored file after ${outcome}`, () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-staging-test-" });
        const files = [path.join(root, "package.json"), path.join(root, "generated.ts")];
        const original = (file: string) =>
          file.endsWith(".json")
            ? new Uint8Array([0xef, 0xbb, 0xbf, 123, 125])
            : new Uint8Array([0xff, 0, 0x80]);
        yield* Effect.forEach(files, (file) => fs.writeFile(file, original(file)));
        const stamped = yield* Deferred.make<void>();
        const operation = withReleaseFileSnapshots(files, (snapshots) =>
          Effect.gen(function* () {
            expect(snapshots[0]?.text()).toBe("{}");
            expect(() => snapshots[1]?.text()).toThrow();
            yield* Effect.forEach(snapshots, ({ path }) => fs.writeFileString(path, "preview"));
            yield* Deferred.succeed(stamped, undefined);
            if (outcome === "interruption") return yield* Effect.never;
          }),
        );
        if (outcome === "interruption") {
          const fiber = yield* Effect.forkChild(operation);
          yield* Effect.raceFirst(Deferred.await(stamped), Fiber.join(fiber));
          yield* Fiber.interrupt(fiber);
        } else {
          yield* operation;
        }
        for (const file of files)
          expect(Uint8Array.from(yield* fs.readFile(file))).toEqual(original(file));
      }).pipe(Effect.provide(NodeServices.layer)),
    );
  }
});
