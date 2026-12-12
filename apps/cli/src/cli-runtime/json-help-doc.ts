import { CommandCapabilitiesAnnotation } from "../root/shared/command-capabilities.js";
import {
  OutputContractSummarySchema,
  outputContractSummary,
} from "../output-discovery.js";
import type { ParameterRecord } from "../cli-parameters.js";
import * as ServiceMap from "effect/Context";
import {
  ParameterSchema,
  ParameterRecordsAnnotation,
  commandSpec,
  toParameterReference,
} from "../cli-parameters.js";
import { Command } from "effect/cli";
import { axmGlobalFlags } from "../cli-flags/index.js";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type { FlagDoc, HelpDoc } from "effect/cli/HelpDoc";

const JsonSubcommandDocSchema = Schema.Struct({
  name: Schema.String,
  alias: Schema.optional(Schema.String),
  shortDescription: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
});

const JsonSubcommandGroupDocSchema = Schema.Struct({
  group: Schema.optional(Schema.String),
  commands: Schema.Array(JsonSubcommandDocSchema),
});

const JsonExampleDocSchema = Schema.Struct({
  command: Schema.String,
  description: Schema.optional(Schema.String),
});

export const JsonHelpDocSchema = Schema.Struct({
  type: Schema.Literal("help"),
  description: Schema.String,
  usage: Schema.String,
  flags: Schema.Array(ParameterSchema),
  inheritedFlags: Schema.optional(Schema.Array(ParameterSchema)),
  globalFlags: Schema.optional(Schema.Array(ParameterSchema)),
  args: Schema.optional(Schema.Array(ParameterSchema)),
  subcommands: Schema.optional(Schema.Array(JsonSubcommandGroupDocSchema)),
  examples: Schema.optional(Schema.Array(JsonExampleDocSchema)),
  learnMore: Schema.optional(Schema.String),
  output: Schema.optional(OutputContractSummarySchema),
});

export type JsonHelpDoc = typeof JsonHelpDocSchema.Type;

export const JsonVersionDocSchema = Schema.Struct({
  type: Schema.Literal("version"),
  name: Schema.String,
  version: Schema.String,
});

const toJsonFlagDoc = (flag: FlagDoc): ParameterRecord => ({
  name: flag.name,
  aliases: flag.aliases,
  type: flag.type,
  required: flag.required,
  ...(Option.isSome(flag.description) ? { description: flag.description.value } : {}),
});

export const toJsonHelpDoc = (
  doc: HelpDoc,
  options?: { readonly learnMore?: string | undefined },
): JsonHelpDoc => {
  const records = ServiceMap.get(doc.annotations, ParameterRecordsAnnotation);
  const globalRecords = commandSpec(
    Command.make("axm").pipe(Command.withGlobalFlags(axmGlobalFlags)),
  ).flags.map(toParameterReference);
  const flagRecord = (flag: FlagDoc): ParameterRecord =>
    records.find((row) => row.kind === "flag" && row.parameter.name === flag.name)?.parameter ??
    toJsonFlagDoc(flag);
  const args = doc.args?.map(
    (arg): ParameterRecord =>
      records.find((row) => row.kind === "argument" && row.parameter.name === arg.name)
        ?.parameter ?? {
        name: arg.name,
        aliases: [],
        type: arg.type,
        required: arg.required,
        ...(Option.isSome(arg.description) ? { description: arg.description.value } : {}),
        ...(arg.variadic ? { variadic: { min: arg.required ? 1 : 0 } } : {}),
      },
  );
  const path = doc.commandPath?.join(" ") ?? doc.usage.replace(/\s*[[<].*$/u, "").trim();
  const usage =
    doc.subcommands !== undefined && doc.subcommands.some((group) => group.commands.length > 0)
      ? `${path} <${path === "axm" ? "command" : "subcommand"}> [flags]`
      : `${path} [flags]${(args ?? [])
          .map((arg) => {
            const name = `<${arg.name}>${arg.variadic === undefined ? "" : "..."}`;
            return ` ${arg.required ? name : `[${name}]`}`;
          })
          .join("")}`;
  return {
    type: "help",
    output: outputContractSummary(
      path,
      ServiceMap.get(doc.annotations, CommandCapabilitiesAnnotation),
    ),
    description: doc.description,
    usage,
    flags: doc.flags.map(flagRecord),
    inheritedFlags: doc.inheritedFlags?.map(flagRecord),
    globalFlags: doc.globalFlags?.map(
      (flag) => globalRecords.find((record) => record.name === flag.name) ?? toJsonFlagDoc(flag),
    ),
    args,
    subcommands: doc.subcommands?.map((group) => ({
      group: group.group,
      commands: group.commands.map((command) => ({
        name: command.name,
        alias: command.alias,
        shortDescription: command.shortDescription,
        description: command.description,
      })),
    })),
    examples: doc.examples?.map((example) => ({
      command: example.command,
      description: example.description,
    })),
    ...(options?.learnMore !== undefined && options.learnMore !== ""
      ? { learnMore: options.learnMore }
      : {}),
  };
};
