import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as PlatformError from "effect/PlatformError";
import * as Layer from "effect/Layer";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";

import { ForkExtensionInvalid } from "./authored-extension-errors.js";
import { extensionName, handle } from "./test-helpers.js";
import { forkExtensionDirectory } from "./fork-extension-directory.js";

describe("forkExtensionDirectory", () => {
  let tempDir: string;
  let sourceDir: string;
  let targetDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "axm-fork-extension-"));
    sourceDir = path.join(tempDir, "source");
    targetDir = path.join(tempDir, "target");
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("validates and copies a regular source manifest with one physical content read", () =>
    Effect.gen(function* () {
      fs.mkdirSync(sourceDir);
      const source = path.join(sourceDir, "skill.json");
      fs.writeFileSync(
        source,
        JSON.stringify({
          owner: "@source",
          type: "skill",
          name: "review",
          version: "4.2.0",
          description: "original",
        }),
      );
      const recorder = yield* FileSystemRecorder;
      const converted = yield* forkExtensionDirectory({
        sourceDir,
        targetDir,
        sourceIdentity: {
          owner: handle("@source"),
          type: "skill",
          name: extensionName("review"),
          version: "4.2.0",
        },
        target: { owner: handle("@target"), type: "skill", name: extensionName("review-plus") },
      });
      expect(recorder.contentReads(source)).toBe(1);
      expect(recorder.calls({ path: source, method: "open" })).toHaveLength(0);
      expect(converted.changelogOmitted).toBe(false);
      expect(JSON.parse(converted.manifestText)).toMatchObject({
        owner: "@target",
        name: "review-plus",
        version: "0.1.0",
        description: "original",
      });
      expect(fs.readFileSync(path.join(targetDir, "skill.json"), "utf8")).toBe(
        converted.manifestText,
      );
    }).pipe(
      Effect.provide(Layer.merge(NodeServices.layer, layerRecordingFileSystem(NodeServices.layer))),
    ),
  );

  it.effect.each(["escaping", "unreadable"] as const)("refuses an %s link before copying", (kind) =>
    Effect.gen(function* () {
      fs.mkdirSync(path.join(sourceDir, "src"), { recursive: true });
      fs.writeFileSync(
        path.join(sourceDir, "skill.json"),
        `${JSON.stringify({ owner: "@source", type: "skill", name: "review", version: "4.2.0" })}\n`,
      );
      fs.writeFileSync(path.join(tempDir, "outside.md"), "outside\n");
      const link = path.join(sourceDir, "src", "outside.md");
      fs.symlinkSync("../../outside.md", link);
      const host = yield* FileSystem.FileSystem;
      const denied = PlatformError.systemError({
        _tag: "PermissionDenied",
        module: "FileSystem",
        method: "readLink",
        pathOrDescriptor: link,
      });
      const failure = yield* forkExtensionDirectory({
        sourceDir,
        targetDir,
        sourceIdentity: {
          owner: handle("@source"),
          type: "skill",
          name: extensionName("review"),
          version: "4.2.0",
        },
        target: { owner: handle("@target"), type: "skill", name: extensionName("review-plus") },
      }).pipe(
        Effect.provideService(FileSystem.FileSystem, {
          ...host,
          readLink: (file) =>
            kind === "unreadable" && file === link ? Effect.fail(denied) : host.readLink(file),
        }),
        Effect.flip,
      );

      expect(failure).toBeInstanceOf(ForkExtensionInvalid);
      if (kind === "unreadable") expect(failure).toMatchObject({ cause: denied });
      expect(fs.existsSync(targetDir)).toBe(false);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
