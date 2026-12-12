import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import { JsonEnvelopeSchema } from "./json-envelope.js";
import { JsonHelpDocSchema, JsonVersionDocSchema } from "./json-help-doc.js";

export const MachineOutputDocumentSchema = Schema.Union([
  JsonEnvelopeSchema,
  JsonHelpDocSchema,
  JsonVersionDocSchema,
]).annotate({
  identifier: "MachineOutputDocument",
  title: "AXM Machine Output Document",
  description:
    "One ordinary result or error envelope, or a formatter-owned help or version document.",
});

/**
 * Every machine-output document kind.
 *
 * @public The context inventory test reads this declaration as the declared
 * population of document kinds.
 */
export const MachineOutputDocumentKindSchema = Schema.Literals([
  "result-envelope-v1",
  "error-envelope-v1",
  "help-document-v1",
  "version-document-v1",
] as const);
export type MachineOutputDocumentKind = typeof MachineOutputDocumentKindSchema.Type;

const decodeHelp = Schema.decodeUnknownOption(JsonHelpDocSchema);
const decodeVersion = Schema.decodeUnknownOption(JsonVersionDocSchema);
const decodeEnvelope = Schema.decodeUnknownOption(JsonEnvelopeSchema);

/**
 * Structurally detects the current machine-output contract. `None` means the
 * document is malformed or uses an unsupported flat payload shape.
 *
 * @example
 * ```ts
 * import { detectMachineOutputDocumentKind } from "axm.sh/runtime"
 *
 * detectMachineOutputDocumentKind({ type: "version", name: "axm", version: "1.2.3" })
 * ```
 */
export const detectMachineOutputDocumentKind = (
  input: unknown,
): Option.Option<MachineOutputDocumentKind> => {
  if (Option.isSome(decodeHelp(input))) return Option.some("help-document-v1");
  if (Option.isSome(decodeVersion(input))) return Option.some("version-document-v1");

  const envelope = decodeEnvelope(input);
  if (Option.isNone(envelope)) return Option.none();
  return Option.some("result" in envelope.value ? "result-envelope-v1" : "error-envelope-v1");
};
