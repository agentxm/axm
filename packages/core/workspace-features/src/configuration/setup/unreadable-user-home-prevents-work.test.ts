import { NativeEntryRemoval } from "@agentxm/workspace-kernel/locations";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";

import { SetupWorkspace } from "../index.js";
import { WorkspaceLocationLive } from "@agentxm/workspace-kernel/workspace-state/live";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

describe("Workspace home configuration", () => {
  for (const scope of ["project", "user"] as const) {
    it.effect(`stops ${scope} location and setup before workspace I/O`, () =>
      Effect.gen(function* () {
        const sourceError = new ConfigProvider.SourceError({ message: "source unavailable" });
        const observations: string[] = [];
        const platform = Layer.mergeAll(
          Layer.succeed(NativeEntryRemoval, {
            unlink: () => Effect.die("Native removal must not run before configuration succeeds"),
            removeEmptyDirectory: () =>
              Effect.die("Native removal must not run before configuration succeeds"),
          }),
          Path.layer,
          ConfigProvider.layer(ConfigProvider.make(() => Effect.fail(sourceError))),
          FileSystem.layerNoop({
            exists: (path) =>
              Effect.sync(() => {
                observations.push(path);
                return false;
              }),
            readFileString: (path) =>
              Effect.sync(() => {
                observations.push(path);
                return "";
              }),
            makeDirectory: (path) =>
              Effect.sync(() => {
                observations.push(path);
              }),
            writeFileString: (path) =>
              Effect.sync(() => {
                observations.push(path);
              }),
          }),
        );
        const options = {
          scope,
          projectRoot: decodeAbsolutePathSync("/workspace"),
          nonInteractive: true,
          telemetryEnabled: false,
          yes: true,
          agents: ["claude-code"],
        };
        const location = WorkspaceLocation.pipe(
          Effect.provide(WorkspaceLocationLive(options)),
          Effect.asVoid,
        );
        const failures = [
          yield* location.pipe(Effect.provide(platform), Effect.flip),
          yield* SetupWorkspace.prepare(options).pipe(Effect.provide(platform), Effect.flip),
        ];
        for (const failure of failures) {
          expect(failure).toMatchObject({ _tag: "ConfigError", cause: sourceError });
        }
        expect(observations).toEqual([]);
      }),
    );
  }
});
