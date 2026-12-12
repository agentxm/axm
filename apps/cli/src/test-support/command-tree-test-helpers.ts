/**
 * Command-tree introspection helpers built on the real CLI parser.
 *
 * Walks `rootCommand` by rendering `--help` for every node, so tests assert
 * against the commands the CLI actually registers rather than a hand-maintained
 * list.
 *
 * @internal Test-only.
 */

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { CliOutput, Command } from "effect/cli";
import type { HelpDoc } from "effect/cli/HelpDoc";

import { makeTestScreen } from "./test-screen.js";
import { rootCommand } from "../app.js";
import { baseLayer } from "../runtime.js";
import { TelemetryClientTest } from "../telemetry/index.js";

export const TEST_VERSION = "0.0.0-test";

export type HelpFiles = Map<string, HelpDoc>;

export const formatCommandPath = (path: ReadonlyArray<string>): string =>
  path.length === 0 ? "axm" : `axm ${path.join(" ")}`;

export const captureHelpDocForArgs = (args: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const files: Array<HelpDoc> = [];
    const renderer = makeTestScreen();
    const formatter: CliOutput.Formatter = {
      ...CliOutput.defaultFormatter({ colors: false }),
      formatHelpDoc: (doc) => {
        files.push(doc);
        return "";
      },
    };

    yield* Command.runWith(rootCommand, { version: TEST_VERSION })(args).pipe(
      Effect.catchTag("ShowHelp", (error) =>
        error.errors.length === 0 ? Effect.void : Effect.fail(error),
      ),
      Effect.provide(Layer.mergeAll(baseLayer, renderer.layer, TelemetryClientTest)),
      Effect.provideService(CliOutput.Formatter, formatter),
    );

    const doc = files[0];
    if (doc === undefined) {
      return yield* Effect.die(new Error(`Expected help output for axm ${args.join(" ")}`));
    }

    return doc;
  });

export const captureHelpDoc = (path: ReadonlyArray<string>) =>
  captureHelpDocForArgs([...path, "--help"]);

export const collectHelpFiles = (
  path: ReadonlyArray<string> = [],
): Effect.Effect<HelpFiles, Effect.Error<ReturnType<typeof captureHelpDoc>>> =>
  Effect.gen(function* () {
    const doc = yield* captureHelpDoc(path);
    const childPaths = (doc.subcommands ?? []).flatMap((group) =>
      group.commands.map((subcommand) => [...path, subcommand.name]),
    );
    const childEntries = yield* Effect.forEach(childPaths, collectHelpFiles);

    return new Map([
      [formatCommandPath(path), doc] as const,
      ...childEntries.flatMap((entries) => Array.from(entries)),
    ]);
  });

/** Every command path the CLI registers, formatted as `axm <path>`. */
export const collectCommandPaths = () =>
  collectHelpFiles().pipe(Effect.map((files) => new Set(files.keys())));

/**
 * Every registered alias invocation path mapped to its canonical command path.
 *
 * Effect exposes aliases on each parent's subcommand help row rather than as
 * independent child documents, so alias coverage is derived after the
 * canonical tree walk.
 */
export const collectCommandAliases = (): ReadonlyMap<string, string> => {
  const aliases = new Map<string, string>();

  const walk = (
    command: Command.Command.Any,
    canonicalParent: ReadonlyArray<string>,
    invocationParents: ReadonlyArray<ReadonlyArray<string>>,
  ): void => {
    for (const child of command.subcommands.flatMap((group) => group.commands)) {
      const canonicalPath = [...canonicalParent, child.name];
      const childNames = child.alias === undefined ? [child.name] : [child.name, child.alias];
      const invocationPaths = invocationParents.flatMap((parent) =>
        childNames.map((name) => [...parent, name]),
      );

      for (const invocationPath of invocationPaths) {
        if (invocationPath.join(" ") === canonicalPath.join(" ")) continue;
        aliases.set(formatCommandPath(invocationPath), formatCommandPath(canonicalPath));
      }

      walk(child, canonicalPath, invocationPaths);
    }
  };

  walk(rootCommand, [], [[]]);
  return aliases;
};
