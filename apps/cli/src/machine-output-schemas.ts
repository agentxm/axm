import * as Schema from "effect/Schema";
import { rootCommand } from "./app.js";
import { registeredCommandCapabilities } from "./root/shared/command-capabilities.js";
import { outputContractSummary, type OutputContractSummary } from "./output-discovery.js";
import { MACHINE_OUTPUT_CONTRACT_ROWS } from "./machine-output-contracts.js";
import { resultPayloadSchemas } from "./machine-output-payloads.js";
import {
  JsonErrorEnvelopeSchema,
  JsonOperationFailureEnvelopeSchema,
  JsonSuccessEnvelopeSchema,
  projectResultSchema,
} from "./cli-runtime/json-envelope.js";
import { JsonHelpDocSchema, JsonVersionDocSchema } from "./cli-runtime/json-help-doc.js";
import { JsonSchemaDocumentSchema } from "./root/schema/contracts.js";
import { schemaObject, standaloneSchema } from "./root/schema/json-schema.js";

const help = JsonHelpDocSchema.annotate({ identifier: "JsonHelpDocSchema" });
const version = JsonVersionDocSchema.annotate({ identifier: "JsonVersionDocSchema" });
const error = JsonErrorEnvelopeSchema.annotate({ identifier: "JsonErrorEnvelopeSchema" });

/** Compose the actual stdout alternatives before compiling JSON Schema. */
export const makeMachineOutputSchema = () => {
  const capabilities = new Map(
    registeredCommandCapabilities(rootCommand).map((entry) => [
      ["axm", ...entry.path].join(" "),
      entry.capabilities,
    ]),
  );
  const contracts: Record<string, OutputContractSummary> = {};
  const routes: Record<string, { readonly $ref: string }> = {};
  const families: Record<string, Schema.Top> = {};
  const familyModes = new Map<string, OutputContractSummary["modes"]>();
  for (const { path, family } of MACHINE_OUTPUT_CONTRACT_ROWS) {
    const summary = outputContractSummary(path, capabilities.get(path));
    if (summary === undefined) throw new Error(`Missing command capabilities for ${path}`);
    contracts[path] = summary;
    if (family.outputClass === "json-refused" || family.outputClass === "external-document")
      continue;
    const key = `family.${family.id}`;
    routes[path] = { $ref: `#/$defs/${key}` };
    const previous = familyModes.get(key);
    if (previous !== undefined) {
      if (previous.join() !== summary.modes.join())
        throw new Error(`${path} has different modes from other ${family.id} commands`);
      continue;
    }
    familyModes.set(key, summary.modes);
    switch (family.outputClass) {
      case "formatter-help":
        families[key] = Schema.Union([help, version, error]);
        break;
      case "json-schema-document":
        families[key] = Schema.Union([JsonSchemaDocumentSchema, error, help, version]);
        break;
      case "structured-result": {
        const result = resultPayloadSchemas[family.id].annotate({
          identifier: `payload.${family.id}`,
        });
        const mode = Schema.Literals(summary.modes);
        families[key] = Schema.Union([
          projectResultSchema(JsonSuccessEnvelopeSchema, (fields) => ({ ...fields, result, mode })),
          projectResultSchema(JsonOperationFailureEnvelopeSchema, (fields) => ({
            ...fields,
            result,
            mode,
          })),
          error,
          help,
          version,
        ]);
        break;
      }
    }
  }

  const document = Schema.toJsonSchemaDocument(Schema.Struct(families), {
    onExcessProperty: "error",
  });
  const definitions = { ...document.definitions, ...schemaObject(document.schema["properties"]) };
  const result = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: "https://axm.sh/schemas/machine-output.schema.json",
    title: "AXM command stdout schemas",
    description:
      "Validate the complete stdout document using its route reference. Diagnostic-record contents remain unfrozen support artifacts.",
    anyOf: Object.keys(families).map((key) => ({ $ref: `#/$defs/${key}` })),
    $defs: definitions,
    "x-axm-command-contracts": contracts,
    "x-axm-routes": routes,
    "x-axm-error-envelope": { $ref: "#/$defs/JsonErrorEnvelopeSchema" },
    "x-axm-formatter-help": { $ref: "#/$defs/JsonHelpDocSchema" },
    "x-axm-formatter-version": { $ref: "#/$defs/JsonVersionDocSchema" },
  };
  // A focused export may not reach every definition in the full document.
  for (const name of Object.keys(definitions))
    standaloneSchema(result, { $ref: `#/$defs/${name}` });
  return result;
};
