/**
 * Unit tests for the bytes a planned publication archive holds: escaping
 * source links are refused, and a clean source tree produces pinned bytes.
 */

import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import { prepareZipArchive } from "./archive.js";

/** The archive bytes prepared from `dir`. */
const archiveBytes = (dir: string) =>
  prepareZipArchive(dir).pipe(Effect.map(({ archive }) => archive.copyBytes()));

const withNodeContext = <A, E>(effect: Effect.Effect<A, E, FileSystem.FileSystem | Path.Path>) =>
  effect.pipe(Effect.provide(NodeServices.layer));

/** sha256 of the archive built from the fixture tree created in `beforeEach`. */
const PINNED_CLEAN_ARCHIVE_DIGEST =
  "8088f03bf9e8cb6b0a4edf119391936a2a847dd61259ab298b3b8debe5a99a73";

describe("prepareZipArchive archive bytes", () => {
  let tmpDir: string;
  let sourceDir: string;

  beforeEach(() => {
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "zip-test-")));
    sourceDir = path.join(tmpDir, "source");
    fs.mkdirSync(sourceDir, { recursive: true });
    fs.writeFileSync(path.join(sourceDir, "hello.txt"), "hello world");
    fs.mkdirSync(path.join(sourceDir, "nested"), { recursive: true });
    fs.writeFileSync(path.join(sourceDir, "nested", "inner.txt"), "inner");
    fs.chmodSync(path.join(sourceDir, "hello.txt"), 0o644);
    fs.chmodSync(path.join(sourceDir, "nested", "inner.txt"), 0o644);
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it.effect("refuses source links that escape the package", () =>
    withNodeContext(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tmpDir, "outside"), "outside");
        fs.symlinkSync("../outside", path.join(sourceDir, "escape"));
        const error = yield* archiveBytes(sourceDir).pipe(Effect.flip);
        expect(error.category).toBe("validation");
      }),
    ),
  );

  // Publish guardrails must only ever reject an archive: rewriting or filtering
  // entries would change the bytes, and with them the integrity digest
  // computed before upload. This pinned digest fails if the output for a clean
  // source tree ever shifts, including its stored (uncompressed) entries.
  it.effect("produces the pinned bytes for a clean source tree", () =>
    withNodeContext(
      Effect.gen(function* () {
        const archive = yield* archiveBytes(sourceDir);
        const digest = crypto.createHash("sha256").update(archive).digest("hex");

        expect(digest).toBe(PINNED_CLEAN_ARCHIVE_DIGEST);
      }),
    ),
  );
});
