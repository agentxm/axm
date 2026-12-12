import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import {
  CHECKSUM_MANIFEST,
  EXPECTED_BINARY_ASSETS,
  EXPECTED_CONTENT_ASSETS,
  generateReleaseChecksums,
  validateReleaseAssets,
} from "./release-checksums.js";

describe("release checksums", () => {
  it.effect("streams the binary files and rejects unrelated assets and changed bytes", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-release-checksums-" });
      const file = (name: string) => path.join(directory, name);
      for (const name of [...EXPECTED_BINARY_ASSETS, ...EXPECTED_CONTENT_ASSETS])
        yield* fs.writeFileString(file(name), `contents:${name}`);
      const first = file(EXPECTED_BINARY_ASSETS[0]);
      yield* fs.writeFile(first, new Uint8Array(128 * 1024 + 1));
      yield* generateReleaseChecksums(directory);
      const validate = validateReleaseAssets(directory);
      expect((yield* validate).size).toBe(5);
      yield* fs.writeFileString(file("extra"), "unexpected");
      expect((yield* Effect.flip(validate)).message).toContain("unexpected");
      yield* fs.remove(file("extra"));
      yield* fs.writeFileString(first, "changed");
      expect((yield* Effect.flip(validate)).message).toContain("checksum mismatch");
      yield* fs.writeFileString(file(CHECKSUM_MANIFEST), "malformed");
      expect((yield* Effect.flip(validate)).message).toContain("Malformed SHA256SUMS");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
