/** Process and formatting boundary shared by the CLI's source generators. */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { format, resolveConfig } from "prettier";

export const runGeneration = <E>(
  generate: Effect.Effect<void, E, FileSystem.FileSystem | Path.Path>,
) => NodeRuntime.runMain(generate.pipe(Effect.provide(NodeServices.layer)));

export class GenerationFailed extends Data.TaggedError("GenerationFailed")<{
  readonly message: string;
  readonly cause?: unknown;
}> {}

export const formatGenerated = (
  filepath: string,
  source: string,
  parser: "json" | "typescript" | "markdown",
) =>
  Effect.tryPromise({
    try: async () => format(source, { ...(await resolveConfig(filepath)), filepath, parser }),
    catch: (cause) => new GenerationFailed({ message: `Cannot format ${filepath}`, cause }),
  });

/** Generated paths are relative to the CLI project regardless of the launch directory. */
export const writeGenerated = Effect.fnUntraced(function* (
  relativePath: string,
  source: string,
  parser: "json" | "typescript",
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const output = path.resolve(import.meta.dirname, "..", relativePath);
  const formatted = yield* formatGenerated(output, source, parser);
  yield* fs.makeDirectory(path.dirname(output), { recursive: true });
  yield* fs.writeFileString(output, formatted);
  yield* Console.log(`Generated: ${relativePath}`);
});
