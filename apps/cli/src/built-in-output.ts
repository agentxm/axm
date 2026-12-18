import {
  extensionHeading,
  outputStyle,
  paintText,
  paragraphDoc,
  writeNote,
  writeResult,
  Output,
  type PaintStyle,
  type OutputWriteFailed,
} from "./screen/index.js";
import {
  isInstallableExtensionTypePlural,
  toInstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import * as Arr from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { CliOutput, type CliError, type HelpDoc } from "effect/cli";

import { parameterHelpLine } from "./cli-parameters.js";
import { toJsonHelpDoc, type JsonHelpDoc } from "./cli-runtime/index.js";
import { LearnMore } from "./formatter.js";

export const extensionGroup = "EXTENSION TYPES";

/** Style the seven names before Effect measures its table. Machine help keeps raw routes. */
const commandHelp = (native: HelpDoc.HelpDoc, help: JsonHelpDoc, style: PaintStyle): string => {
  const formatter = CliOutput.defaultFormatter({ colors: style.colors, globalFlags: "summary" });
  const subcommands = native.subcommands?.map((group) => {
    if (group.group !== extensionGroup || !style.colors) return group;
    const commands = Arr.map(group.commands, (entry) => {
      if (!isInstallableExtensionTypePlural(entry.name)) return entry;
      const label = extensionHeading(toInstallableExtensionType(entry.name), entry.name);
      return { ...entry, name: paintText(paragraphDoc([label]), style).join("") };
    });
    return { ...group, commands };
  });
  const describe = <A extends HelpDoc.FlagDoc | HelpDoc.ArgDoc>(
    entries: ReadonlyArray<A>,
    facts: JsonHelpDoc["flags"] = [],
  ) =>
    entries.map((entry, index) => {
      const parameter = facts[index];
      return parameter === undefined
        ? entry
        : { ...entry, description: Option.some(parameterHelpLine(parameter)) };
    });
  const body = formatter.formatHelpDoc({
    ...native,
    ...(subcommands && { subcommands }),
    usage: help.usage,
    flags: describe(native.flags, help.flags),
    ...(native.inheritedFlags && {
      inheritedFlags: describe(native.inheritedFlags, help.inheritedFlags),
    }),
    ...(native.globalFlags && { globalFlags: describe(native.globalFlags, help.globalFlags) }),
    ...(native.args && { args: describe(native.args, help.args) }),
  });
  const output = help.output;
  const contract =
    output === undefined
      ? undefined
      : [
          "OUTPUT",
          `  ${output.effects}`,
          `  ${output.meaning}`,
          `  Schema: ${output.schemaCommand}`,
        ].join("\n");
  return [body, contract, help.learnMore].filter(Boolean).join("\n\n") + "\n";
};

export const presentBuiltInOutput = (
  event: CliOutput.Presenter.Event,
  options: {
    readonly helpRequest: CliError.ShowHelp | undefined;
  },
): Effect.Effect<void, OutputWriteFailed, Output> =>
  Effect.gen(function* () {
    const screen = yield* Output;
    const usageError =
      event._tag === "InvalidInvocation" ||
      (options.helpRequest !== undefined && options.helpRequest.errors.length > 0);
    if (event._tag === "Version") {
      const value = screen.machine
        ? JSON.stringify({ type: "version", name: event.name, version: event.version }, null, 2)
        : event.version;
      return yield* writeResult(screen, value + "\n");
    }
    const document = toJsonHelpDoc(event.helpDoc, {
      learnMore: Context.get(event.helpDoc.annotations, LearnMore),
    });
    if (screen.machine) {
      if (!usageError) yield* writeResult(screen, JSON.stringify(document, null, 2) + "\n");
      return;
    }
    if (usageError) {
      const path = event.helpDoc.commandPath?.join(" ") ?? "axm";
      const hasHelpAction = options.helpRequest?.errors.some(
        (entry) => entry._tag === "UnknownSubcommand",
      );
      const help = hasHelpAction ? "" : `\nHELP   ${path} --help`;
      return yield* writeNote(screen, `USAGE  ${document.usage}${help}\n`);
    }
    yield* writeResult(
      screen,
      commandHelp(event.helpDoc, document, yield* outputStyle(screen, "stdout")),
    );
  });
