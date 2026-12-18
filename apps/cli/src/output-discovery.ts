import * as Schema from "effect/Schema";
import type { CommandCapabilities } from "./root/shared/command-capabilities.js";
import { MACHINE_OUTPUT_CONTRACT_ROWS } from "./machine-output-contracts.js";

export const OutputContractSummarySchema = Schema.Struct({
  class: Schema.Literals([
    "formatter-help",
    "structured-result",
    "json-refused",
    "external-document",
    "json-schema-document",
  ]),
  modes: Schema.Array(Schema.Literals(["query", "preview", "apply"])),
  effects: Schema.String,
  meaning: Schema.String,
  schemaCommand: Schema.String,
});
export type OutputContractSummary = typeof OutputContractSummarySchema.Type;

const commandOutputModes = (
  capabilities: CommandCapabilities,
): ReadonlyArray<"query" | "preview" | "apply"> => {
  const { effect, preview } = capabilities;
  return [
    ...(effect === "none" || typeof effect === "object" ? ["query" as const] : []),
    ...(preview ? ["preview" as const] : []),
    ...(effect !== "none" ? ["apply" as const] : []),
  ];
};

const commandEffects = ({ effect, preview }: CommandCapabilities): string => {
  const conditional = typeof effect === "object";
  return [
    effect === "none" || conditional ? "Default: read only." : `Default: changes ${effect}.`,
    ...(conditional ? [`--${effect.when}: changes ${effect.changes}.`] : []),
    ...(preview
      ? [`${conditional ? `--${effect.when} ` : ""}--preview: assess without applying.`]
      : []),
  ].join(" ");
};

/** One register supplies human help, machine help, and focused discovery. */
export const outputContractSummary = (
  path: string,
  capabilities: CommandCapabilities | undefined,
): OutputContractSummary | undefined => {
  const family = MACHINE_OUTPUT_CONTRACT_ROWS.find((row) => row.path === path)?.family;
  return family === undefined || capabilities === undefined
    ? undefined
    : {
        class: family.outputClass,
        modes: commandOutputModes(capabilities),
        effects: commandEffects(capabilities),
        meaning: family.rationale,
        schemaCommand: `axm schema${path === "axm" ? "" : ` ${path.slice(4)}`}`,
      };
};
