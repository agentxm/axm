import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import {
  preflightNativeConfigReaders,
  selectConfiguredNativeReaderCheck,
} from "./native-config-readers.js";

describe("physical native config reader compatibility", () => {
  it.effect.each(["existing", "initially absent"] as const)(
    "two proposals share configured alias resolution and a fresh selection detects a new co-reader: %s",
    (initial) =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped();
        const file = path.join(root, ".claude/settings.json");
        const alias = path.join(root, ".gemini/settings.json");
        yield* fs.makeDirectory(path.dirname(file));
        yield* fs.writeFileString(file, "{}\n");
        if (initial === "existing") {
          yield* fs.makeDirectory(path.dirname(alias));
          yield* fs.writeFileString(alias, "{}\n");
        }
        const calls: string[] = [];
        const listings: string[] = [];
        const counting = {
          ...fs,
          readDirectory: (target: string, options?: Parameters<typeof fs.readDirectory>[1]) =>
            Effect.sync(() => listings.push(target)).pipe(
              Effect.andThen(fs.readDirectory(target, options)),
            ),
          realPath: (target: string) =>
            Effect.sync(() => calls.push(target)).pipe(Effect.andThen(fs.realPath(target))),
        };
        const select = selectConfiguredNativeReaderCheck({
          workspaceRoot: root,
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
          scope: "project",
          configuredAgentIds: ["claude-code", "gemini-cli"],
        }).pipe(Effect.provideService(FileSystem.FileSystem, counting));
        const check = yield* select;
        const first = [...calls];
        expect(listings.filter((target) => target === root)).toHaveLength(1);
        expect(first.filter((target) => target === alias)).toHaveLength(
          initial === "existing" ? 1 : 0,
        );
        expect(first).not.toContain(path.join(root, ".qwen/settings.json"));
        const original = { physicalPath: file, writerFormat: "json", raw: "{}\n" } as const;
        const proposal = {
          ...original,
          proposedRaw: JSON.stringify({
            hooks: {
              PreToolUse: [
                { matcher: "Write", hooks: [{ type: "command", command: "echo audit" }] },
              ],
            },
          }),
        };
        yield* check(original);
        yield* check(proposal);
        expect(calls).toEqual(first);
        expect(listings.filter((target) => target === root)).toHaveLength(1);
        if (initial === "existing") yield* fs.remove(alias);
        else yield* fs.makeDirectory(path.dirname(alias));
        yield* fs.symlink("../.claude/settings.json", alias);
        const fresh = yield* select;
        expect((yield* fresh(proposal).pipe(Effect.result))._tag).toBe("Failure");
        expect(listings.filter((target) => target === root)).toHaveLength(2);
        expect(calls.filter((target) => target === alias)).toHaveLength(
          initial === "existing" ? 2 : 1,
        );
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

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
