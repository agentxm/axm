import * as nodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as PlatformError from "effect/PlatformError";
import type { AddSubagentArgs } from "../agents/coding-agent.js";
import { codingAgentForId } from "../agents/adapters.js";
import { NativeWriteAuthorityPermissive } from "../testing.js";
import { removeSubagentFiles } from "./sync.js";
import { writePreparedSubagentFile } from "../index.js";

const TestLayer = Layer.merge(NodeServices.layer, NativeWriteAuthorityPermissive);
const withNode = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provide(TestLayer));

it.effect("refuses unreadable output before either publication or withdrawal", () =>
  withNode(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const filePath = nodePath.join(root, "review.md");
      yield* fs.writeFileString(filePath, "Existing native content\n");
      let decisions = 0;
      const unreadable: FileSystem.FileSystem = {
        ...fs,
        readFileString: () =>
          Effect.fail(
            PlatformError.systemError({
              _tag: "PermissionDenied",
              module: "FileSystem",
              method: "readFileString",
            }),
          ),
      };
      const error = yield* writePreparedSubagentFile({
        workspaceRoot: root,
        filePath,
        content: "Replacement\n",
        bindings: [{ path: filePath, directory: root }],
        decideWrite: () =>
          Effect.sync<Effect.Success<ReturnType<AddSubagentArgs["decideWrite"]>>>(() => {
            decisions++;
            return { _tag: "write" };
          }),
      }).pipe(Effect.provideService(FileSystem.FileSystem, unreadable), Effect.flip);
      expect(error._tag).toBe("SubagentIoFailed");
      const removal = yield* removeSubagentFiles({
        workspaceRoot: root,
        scope: "project",
        subagentName: "review",
        renderedFilePaths: ["review.md"],
        decideRemoval: () => Effect.die("Unreadable bytes cannot authorize removal"),
      }).pipe(Effect.provideService(FileSystem.FileSystem, unreadable), Effect.flip);
      expect(removal._tag).toBe("SubagentIoFailed");
      expect(decisions).toBe(0);
      expect(yield* fs.readFileString(filePath)).toBe("Existing native content\n");
    }).pipe(Effect.scoped),
  ),
);

it.effect("refuses a prepared file after any reader alias changes physical destination", () =>
  withNode(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const first = nodePath.join(root, "first");
      const second = nodePath.join(root, "second");
      const alias = nodePath.join(root, "alias");
      yield* fs.makeDirectory(first);
      yield* fs.makeDirectory(second);
      yield* fs.symlink(first, alias);
      const filePath = nodePath.join(first, "review.md");
      const other = nodePath.join(second, "review.md");
      yield* fs.writeFileString(filePath, "Original\n");
      yield* fs.writeFileString(other, "Foreign\n");
      const args = {
        workspaceRoot: root,
        filePath,
        content: "Prepared\n",
        bindings: [
          { path: filePath, directory: first },
          { path: nodePath.join(alias, "review.md"), directory: alias },
        ],
        decideWrite: () =>
          Effect.sync<Effect.Success<ReturnType<AddSubagentArgs["decideWrite"]>>>(() => ({
            _tag: "write" as const,
          })),
      };
      expect(yield* writePreparedSubagentFile(args)).toMatchObject({
        _tag: "written",
        decision: "write",
      });
      yield* fs.remove(alias);
      yield* fs.symlink(second, alias);
      expect(
        yield* writePreparedSubagentFile({ ...args, content: "Must not write\n" }),
      ).toMatchObject({ _tag: "conflict" });
      expect(yield* fs.readFileString(filePath)).toBe("Prepared\n");
      expect(yield* fs.readFileString(other)).toBe("Foreign\n");
    }).pipe(Effect.scoped),
  ),
);

it.effect("roo removal preserves mode entries without a native ownership proof", () =>
  withNode(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      const file = nodePath.join(root, ".roomodes");
      const original = JSON.stringify({
        customModes: [{ slug: "test-subagent", roleDefinition: "User" }],
      });
      yield* fs.writeFileString(file, original);
      const outcome = yield* codingAgentForId("roo").removeSubagent({
        workspaceRoot: root,
        scope: "project",
        subagentName: "test-subagent",
        decideRemoval: () => Effect.succeed({ _tag: "delete" } as const),
        renderedFilePaths: [".roomodes"],
      });
      expect(outcome._tag).toBe("unsupported");
      expect(yield* fs.readFileString(file)).toBe(original);
    }).pipe(Effect.scoped),
  ),
);
