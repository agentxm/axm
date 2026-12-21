import { CanonicalNativePathLive } from "@agentxm/workspace-kernel/locations/live";
import * as Layer from "effect/Layer";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import { NativeImportInvalid } from "./authored-extension-errors.js";
import { extensionName, handle } from "./test-helpers.js";
import { importNativeExtensionDirectory } from "./import-native-extension-directory.js";

const nativeSubagent = "---\nname: reviewer\ndescription: Review evidence\n---\n\nReview.\n";

describe("importNativeExtensionDirectory", () => {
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

  it.effect(
    "native Skill selection and copying share one root listing and still inspect its nested payload",
    () =>
      Effect.gen(function* () {
        write("native/SKILL.md", "# Imported");
        write("native/references/detail.md", "nested");
        const source = path.join(root, "native");
        const target = path.join(root, "stage");
        const recording = yield* FileSystemRecorder;
        yield* importNativeExtensionDirectory({
          sourcePath: source,
          targetDir: target,
          target: {
            owner: handle("@acme"),
            type: "skill",
            name: extensionName("reviewer"),
          },
        });
        for (const directory of [source, path.join(source, "references")])
          expect(
            recording
              .calls({ path: directory })
              .filter(
                ({ method }) => method === "readDirectory" || method === "readDirectoryEntries",
              ),
          ).toHaveLength(1);
        expect(fs.readFileSync(path.join(target, "src/references/detail.md"), "utf8")).toBe(
          "nested",
        );
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            NodeServices.layer,
            Layer.provide(CanonicalNativePathLive, NodeServices.layer),
            layerRecordingFileSystem(NodeServices.layer),
          ),
        ),
      ),
  );

  it.effect("refuses a subagent source directory with two definition files", () =>
    Effect.gen(function* () {
      write("native/reviewer.md", nativeSubagent);
      write("native/reviewer.toml", 'name = "reviewer"\n');
      const targetDir = path.join(root, "staging", "package");

      const result = yield* Effect.result(
        importNativeExtensionDirectory({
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
