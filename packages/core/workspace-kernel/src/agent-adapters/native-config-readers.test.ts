import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { preflightNativeConfigReaders } from "./native-config-readers.js";

describe("physical native config reader compatibility", () => {
  it.effect.each([false, true])(
    "only a configured aliased Hook reader constrains an event: %s",
    (configured) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, ".claude/settings.json");
        yield* fs.makeDirectory(path.dirname(file));
        yield* fs.makeDirectory(path.join(root, ".gemini"));
        yield* fs.writeFileString(file, "{}\n");
        yield* fs.symlink("../.claude/settings.json", path.join(root, ".gemini/settings.json"));
        const result = yield* preflightNativeConfigReaders({
          workspaceRoot: root,
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
          scope: "project",
          physicalPath: file,
          configuredAgentIds: configured ? ["claude-code", "gemini-cli"] : ["claude-code"],
          writerFormat: "json",
          raw: "{}\n",
          proposedRaw: JSON.stringify({
            hooks: {
              PreToolUse: [
                { matcher: "Write", hooks: [{ type: "command", command: "echo audit" }] },
              ],
            },
          }),
        }).pipe(Effect.result);
        expect(result._tag).toBe(configured ? "Failure" : "Success");
        expect(yield* fs.readFileString(file)).toBe("{}\n");
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
