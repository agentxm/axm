import * as nodeFs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it, afterEach, beforeEach } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { readInstallMeta, writeInstallMeta } from "./install-meta.js";

describe("writeInstallMeta", () => {
  let tempDir: string;
  let dataDir: string;

  beforeEach(() => {
    tempDir = nodeFs.mkdtempSync(nodePath.join(os.tmpdir(), "install-meta-test-"));
    dataDir = nodePath.join(tempDir, ".axm");
  });

  afterEach(() => {
    nodeFs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("atomically persists package-manager ownership evidence", () =>
    Effect.gen(function* () {
      yield* writeInstallMeta(dataDir, {
        schemaVersion: 2,
        method: "pnpm",
        installedAt: DateTime.makeUnsafe("2026-03-31T12:00:00.000Z"),
        packageName: "axm.sh",
        managerMajorVersion: 10,
        executablePath: "/tmp/pnpm/bin/axm",
      });

      const result = Option.getOrThrow(yield* readInstallMeta(dataDir));
      expect(result).toMatchObject({
        schemaVersion: 2,
        method: "pnpm",
        packageName: "axm.sh",
        managerMajorVersion: 10,
        executablePath: "/tmp/pnpm/bin/axm",
      });
      expect(nodeFs.readdirSync(dataDir)).toEqual(["install-meta.json"]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
