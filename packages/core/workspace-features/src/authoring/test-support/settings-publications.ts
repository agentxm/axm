import * as native from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { authoringWorkspaceEnvironment, type AuthoringWorkspace } from "./authoring-workspace.js";

/** Physical rename and byte-read receipts below the document publisher. */
export const observeSettingsPublications = (world: AuthoringWorkspace) => {
  const settings = path.join(world.root, "axm.json");
  const holder = path.join(world.root, ".axm/tmp/workspace-transition.lock/holder.json");
  const publications: Array<{ readonly locked: boolean; readonly state: unknown }> = [];
  const lockedReads: Array<string> = [];
  const scratchPrefixes: Array<string | undefined> = [];
  const counted = Layer.effect(
    FileSystem.FileSystem,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      return FileSystem.make({
        ...fs,
        makeTempDirectory: (options) =>
          fs.makeTempDirectory(options).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                scratchPrefixes.push(options?.prefix);
              }),
            ),
          ),
        readFile: (file) =>
          fs.readFile(file).pipe(
            Effect.tap((bytes) =>
              Effect.sync(() => {
                if (file === settings && native.existsSync(holder))
                  lockedReads.push(new TextDecoder().decode(bytes));
              }),
            ),
          ),
        rename: (source, destination) =>
          fs.rename(source, destination).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                if (destination !== settings) return;
                publications.push({ locked: native.existsSync(holder), state: world.settings() });
              }),
            ),
          ),
      });
    }),
  ).pipe(Layer.provideMerge(NativePlatformTest));

  return {
    publications,
    lockedReads,
    scratchPrefixes,
    layer: authoringWorkspaceEnvironment(world, counted).layer,
  };
};
