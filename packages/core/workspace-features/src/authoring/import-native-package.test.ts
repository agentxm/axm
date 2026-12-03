import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import { NativeImportInvalid } from "./authored-package-errors.js";
import { extensionName, handle } from "./test-helpers.js";
import { importNativeExtensionPackage } from "./import-native-package.js";

const nativeSubagent = "---\nname: reviewer\ndescription: Review evidence\n---\n\nReview.\n";

describe("importNativeExtensionPackage", () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-import-native-"));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const write = (relative: string, content: string): void => {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  };

  it.effect("refuses a subagent source directory with two definition files", () =>
    Effect.gen(function* () {
      write("native/reviewer.md", nativeSubagent);
      write("native/reviewer.toml", 'name = "reviewer"\n');
      const targetDir = path.join(root, "staging", "package");

      const result = yield* Effect.result(
        importNativeExtensionPackage({
          sourcePath: path.join(root, "native"),
          targetDir,
          target: { owner: handle("@acme"), type: "subagent", name: extensionName("reviewer") },
          sourceAgent: "claude-code",
        }),
      ).pipe(Effect.provide(NodeServices.layer));

      expect(Result.isFailure(result) ? result.failure : undefined).toBeInstanceOf(
        NativeImportInvalid,
      );
      expect(fs.existsSync(targetDir)).toBe(false);
    }),
  );
});
