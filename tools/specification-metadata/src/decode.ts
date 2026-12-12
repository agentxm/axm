/**
 * Decoders for the shared specification contract.
 *
 * Catalog tooling extracts each literal statically; result adapters read the
 * exported constant at run time. Both decode the unknown value through these
 * schemas so every corpus applies one vocabulary with one set of messages.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Result from "effect/Result";
import * as Schema from "effect/Schema";

import { formatSchemaIssuesToLines } from "./schema-issues.js";
import {
  BoundEvidenceSchema,
  ExecutionBindingSchema,
  ProductGoalRegistrySchema,
  SpecificationMetadataSchema,
  type ExecutionBinding,
  type ProductGoalRegistry,
  type SpecificationMetadata,
} from "./contract.js";

export type DecodeResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issues: readonly string[] };

const toDecodeResult = <T>(result: Result.Result<T, Schema.SchemaError>): DecodeResult<T> =>
  Result.isSuccess(result)
    ? { ok: true, value: result.success }
    : { ok: false, issues: formatSchemaIssuesToLines(result.failure.issue) };

/**
 * Metadata is a closed literal: a field the contract does not define is a
 * decoding failure, never ignored.
 */
const decodeMetadata = Schema.decodeUnknownResult(SpecificationMetadataSchema, {
  onExcessProperty: "error",
});
const decodeRegistry = Schema.decodeUnknownResult(ProductGoalRegistrySchema);
const decodeBinding = Schema.decodeUnknownResult(ExecutionBindingSchema);
const decodeEvidence = Schema.decodeUnknownResult(BoundEvidenceSchema);

/**
 * Decode closed specification metadata. Invalid or extra fields produce issues.
 *
 * @example
 * ```ts
 * import { decodeSpecificationMetadata } from "@agentxm/specification-metadata"
 *
 * decodeSpecificationMetadata({ requirement: "incomplete" }).ok // false
 * ```
 */
export const decodeSpecificationMetadata = (value: unknown): DecodeResult<SpecificationMetadata> =>
  toDecodeResult(decodeMetadata(value));

/**
 * Read goals by identifier and report malformed names or definitions as issues.
 *
 * @example
 * ```ts
 * import { decodeProductGoalRegistry } from "@agentxm/specification-metadata"
 *
 * decodeProductGoalRegistry({ discovery: { outcome: "Find relevant titles." } })
 * ```
 */
export const decodeProductGoalRegistry = (value: unknown): DecodeResult<ProductGoalRegistry> =>
  toDecodeResult(decodeRegistry(value));

/**
 * Check a boundary and its requirement references, returning issues for malformed bindings.
 *
 * @example
 * ```ts
 * import { decodeExecutionBinding } from "@agentxm/specification-metadata"
 *
 * decodeExecutionBinding({ requirements: [], boundary: "process" }).ok // false
 * ```
 */
export const decodeExecutionBinding = (value: unknown): DecodeResult<ExecutionBinding> =>
  toDecodeResult(decodeBinding(value));

/**
 * Decode a nonempty list of gates or return the issues preventing its use.
 *
 * @example
 * ```ts
 * import { decodeBoundEvidence } from "@agentxm/specification-metadata"
 *
 * decodeBoundEvidence([{ gate: "typecheck", verifies: "The consumer compiles." }])
 * ```
 */
export const decodeBoundEvidence = (
  value: unknown,
): DecodeResult<typeof BoundEvidenceSchema.Type> =>
  toDecodeResult(decodeEvidence(value));
