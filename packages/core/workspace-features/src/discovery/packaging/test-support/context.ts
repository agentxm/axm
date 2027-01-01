import { makeMemoryFileSystem, withoutNativeIo } from "@agentxm/test-support";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Stream from "effect/Stream";
import * as Path from "effect/Path";
import { expect } from "vitest";
import { listProjectEntries } from "../detect.js";
import type { PackageDetector } from "../types.js";

/**
 * Run the real parsers and readers over a fresh, byte-backed filesystem port.
 * This does not establish OS permissions, physical path identity or process
 * behavior. The shared native/memory adapter contract lives in
 * tools/test-support/src/memory-file-system.test.ts; native discovery stays in
 * discovery/discover/reports-companions-for-detected-dependencies.test.ts and
 * discovery/discover/identifies-local-only-recommendations.test.ts. Their
 * owning test targets provide separately attributable execution evidence.
 */
export const withPackagingContext = <A, E, R>(
  effect: Effect.Effect<A, E, R>,
  {
    files = {},
    env = {},
  }: {
    readonly files?: Readonly<Record<string, string | Uint8Array>>;
    readonly env?: Readonly<Record<string, string>>;
  } = {},
) =>
  Effect.suspend(() => {
    const memory = makeMemoryFileSystem();
    for (const [path, contents] of Object.entries(files)) memory.files.writeFile(path, contents);
    const platform = Layer.mergeAll(
      Layer.succeed(FileSystem.FileSystem, {
        ...memory.fileSystem,
        // The in-memory port has no file descriptors. Metadata reads consume a single byte chunk.
        stream: (path) => Stream.fromEffect(memory.fileSystem.readFile(path)),
      }),
      Path.layer,
      ConfigProvider.layer(ConfigProvider.fromEnv({ env })),
    );
    return withoutNativeIo(
      effect.pipe(
        Effect.provide(platform),
        Effect.ensuring(Effect.sync(() => expect(memory.failures).toEqual([]))),
      ),
    );
  });

/**
 * Run one detector over `projectDir` with its own listing of that directory,
 * as one detection gives it to each of its detectors.
 */
export const detectIn = (detector: PackageDetector, projectDir: string) =>
  Effect.flatMap(listProjectEntries(projectDir), (projectEntries) =>
    detector.detect(projectDir, projectEntries),
  );
