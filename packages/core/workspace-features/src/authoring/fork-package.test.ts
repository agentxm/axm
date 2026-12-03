import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";

import { ForkPackageInvalid } from "./authored-package-errors.js";
import { extensionName, handle } from "./test-helpers.js";
import { forkExtensionPackage } from "./fork-package.js";

describe("forkExtensionPackage", () => {
  let tempDir: string;
  let sourceDir: string;
  let targetDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-fork-package-"));
    sourceDir = path.join(tempDir, "source");
    targetDir = path.join(tempDir, "target");
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("refuses a link that escapes the package root", () =>
    Effect.gen(function* () {
      fs.mkdirSync(path.join(sourceDir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(sourceDir, "skill.json"),
        `${JSON.stringify({ owner: "@source", type: "skill", name: "review", version: "4.2.0" })}\n`,
      );
      fs.writeFileSync(path.join(tempDir, "outside.md"), "outside\n");
      fs.symlinkSync("../../outside.md", path.join(sourceDir, "src", "outside.md"));

      const result = yield* Effect.result(
        forkExtensionPackage({
          sourceDir,
          targetDir,
          sourceIdentity: {
            owner: handle("@source"),
            type: "skill",
            name: extensionName("review"),
            version: "4.2.0",
          },
          target: { owner: handle("@target"), type: "skill", name: extensionName("review-plus") },
        }),
      ).pipe(Effect.provide(NodeServices.layer));

      expect(Result.isFailure(result) ? result.failure : undefined).toBeInstanceOf(
        ForkPackageInvalid,
      );
      expect(fs.existsSync(targetDir)).toBe(false);
    }),
  );
});
