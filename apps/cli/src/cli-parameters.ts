// @effect-diagnostics unstableApiUsage:off — CommandSpec is verified against every shipped command and the published reference.
/** Shared parser-derived parameter records for human help, machine help, and reference generation. */
import * as ServiceMap from "effect/Context";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { Command, Param, CommandSpec } from "effect/cli";
const ParameterChoiceSchema = Schema.Struct({
  value: Schema.String,
});

export const ParameterVariadicSchema = Schema.Struct({
  min: Schema.optionalKey(Schema.Int),
  max: Schema.optionalKey(Schema.Int),
});

export const ParameterSchema = Schema.Struct({
  name: Schema.String,
  aliases: Schema.Array(Schema.String),
  type: Schema.String,
  required: Schema.Boolean,
  description: Schema.optionalKey(Schema.String),
  valueName: Schema.optionalKey(Schema.String),
  variadic: Schema.optionalKey(ParameterVariadicSchema),
  choices: Schema.optionalKey(Schema.Array(ParameterChoiceSchema)),
  default: Schema.optionalKey(Schema.Union([Schema.String, Schema.Number, Schema.Boolean])),
  range: Schema.optionalKey(Schema.Struct({ min: Schema.Number, max: Schema.Number })),
});

export type ParameterRecord = typeof ParameterSchema.Type;
/** Numeric validation is opaque to CommandSpec, so annotate only its bounds. */
const ParameterRange = ServiceMap.Reference<ParameterRecord["range"]>("axm/help-range", {
  defaultValue: () => undefined,
});

export const withParameterRange =
  (min: number, max: number) =>
  <Kind extends Param.ParamKind>(self: Param.Param<Kind, number>) =>
    self.pipe(
      Param.filter(
        (value) => value >= min && value <= max,
        () => `Value must be between ${min} and ${max}`,
      ),
      Param.annotate(ParameterRange, { min, max }),
    );

/** Only the command whose help is being displayed needs its parameter details. */
export const HelpParameters = ServiceMap.Reference<
  () => Pick<CommandSpec.Spec, "flags" | "arguments">
>("axm/help-parameters", { defaultValue: () => () => ({ flags: [], arguments: [] }) });

export const commandSpecAt = (root: Command.Command.Any, path: ReadonlyArray<string>) =>
  CommandSpec.resolve(root, [root.name, ...path], { builtIns: [] });

/** Resolve the local surface only. Inherited and built-in flags belong to the enclosing command. */
export const commandSpec = (command: Command.Command.Any) =>
  Option.getOrThrow(commandSpecAt(command, []));

const largeChoiceReference = (name: string): string => {
  switch (name) {
    case "agent":
    case "render":
    case "source-agent":
      return "axm agents list --available";
    case "ecosystem":
      return "axm help package-extensions";
    default:
      throw new Error(`Large choice set ${name} needs a help reference`);
  }
};

export const parameterHelpLine = (parameter: ParameterRecord): string => {
  const facts: Array<string> = [];
  if (parameter.choices !== undefined)
    facts.push(
      `choices: ${parameter.choices.length <= 12 ? parameter.choices.map(({ value }) => value).join(", ") : `see ${largeChoiceReference(parameter.name)}`}`,
    );
  else if (parameter.range !== undefined)
    facts.push(`${parameter.range.min}-${parameter.range.max}`);
  // Boolean absence is the normal switch convention; an enabled default is a
  // material fact. Both values remain explicit in the machine record.
  if (parameter.default !== undefined && parameter.default !== false)
    facts.push(`default ${String(parameter.default)}`);
  if (parameter.variadic !== undefined) facts.push("repeatable");
  if (parameter.required) facts.push("required");
  return `${parameter.description ?? ""}${facts.length === 0 ? "" : ` (${facts.join("; ")})`}`;
};

const formatAlias = (alias: string): string => (alias.length === 1 ? `-${alias}` : `--${alias}`);

export const toParameterReference = (
  param: CommandSpec.Flag | CommandSpec.Argument,
): ParameterRecord => {
  const range = ServiceMap.get(param.annotations, ParameterRange);
  const fallback = param.fallbacks.find((entry) => entry._tag === "Default")?.value;
  const bounds = param.variadic;
  return {
    name: param.name,
    aliases: "aliases" in param ? param.aliases.map(formatAlias) : [],
    type: param.typeName,
    required: param.type._tag !== "Boolean" && param.required,
    ...(param.description === undefined ? {} : { description: param.description }),
    ...(param.metavar === undefined ? {} : { valueName: param.metavar }),
    ...(bounds === undefined
      ? {}
      : {
          variadic: {
            ...(bounds.min === undefined ? {} : { min: bounds.min }),
            ...(bounds.max === undefined ? {} : { max: bounds.max }),
          },
        }),
    ...(param.type._tag === "Choice"
      ? { choices: param.type.values.map((value) => ({ value })) }
      : {}),
    ...(typeof fallback === "boolean" ||
    typeof fallback === "number" ||
    typeof fallback === "string"
      ? { default: fallback }
      : {}),
    ...(range === undefined ? {} : { range }),
  };
};
