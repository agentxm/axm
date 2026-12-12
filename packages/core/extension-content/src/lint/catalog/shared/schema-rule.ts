/**
 * Shared schema-delegation plumbing for `-schema-valid` rules.
 *
 * Every rule whose id ends in `-schema-valid` implements `check` by
 * running the canonical schema through `Schema.decodeUnknownResult` with
 * `onExcessProperty: "ignore"` and `errors: "all"`, then mapping the issues
 * through `issuesToFindings`.
 *
 * The helper is intentionally narrow — only the surface the `-schema-valid`
 * rules need.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import * as Predicate from "effect/Predicate";
import { describeSchemaDocument } from "../../describe-document.js";
import { issuesToFindings } from "../../issues-to-findings.js";
import type { AdvisoryFinding, Severity } from "../../rule.js";
import { isManifestJsonParseFailure, manifestJsonParseFailureToFinding } from "./manifest-json.js";

// -----------------------------------------------------------------------------
// schemaDecodeFindings
// -----------------------------------------------------------------------------

/**
 * Decode `input` against `schema` (excess keys ignored, all issues collected)
 * and return one advisory finding per leaf issue. Success produces `[]`.
 *
 * `input` of `undefined` short-circuits to `[]` — the caller is expected to
 * have already guarded on "manifest exists" via the complementary
 * `-present` rule.
 *
 * @param ruleId   - `<namespace>/<name>` id of the calling rule.
 * @param severity - Severity to stamp on each emitted finding.
 * @param file     - Accessor-relative file path to stamp on `location.file`.
 * @param schema   - Canonical Effect schema; `Schema.decodeUnknownResult`
 *                   runs with `onExcessProperty: "ignore"` and `errors: "all"`.
 * @param input    - Raw decoded JSON value to check (typically `subject.*Json`).
 *
 * @experimental This API is unstable and may change without notice.
 *
 * @example
 * ```ts
 * import { schemaDecodeFindings } from "@agentxm/extension-content/lint"
 *
 * import * as Schema from "effect/Schema"
 * schemaDecodeFindings("skill/name", "error", "skill.json", Schema.NonEmptyString, "")
 * ```
 */
export const schemaDecodeFindings = <A, I>(
  ruleId: string,
  severity: Severity,
  file: string,
  schema: Schema.Codec<A, I>,
  input: unknown,
): ReadonlyArray<AdvisoryFinding> => {
  if (input === undefined) {
    return [];
  }
  if (isManifestJsonParseFailure(input)) {
    return [manifestJsonParseFailureToFinding(ruleId, severity, file, input)];
  }
  const result = Schema.decodeUnknownResult(schema)(input, {
    onExcessProperty: "ignore",
    errors: "all",
  });
  if (Result.isSuccess(result)) {
    return [];
  }
  return issuesToFindings(ruleId, severity, file, result.failure.issue);
};

// -----------------------------------------------------------------------------
// enumerateUnknownTopLevelKeys
// -----------------------------------------------------------------------------

/**
 * Read the top-level field names of a `Schema.Struct` value.
 *
 * Callers produce an `allowedKeys` set in one place, driven by the schema
 * itself — no copy-paste of field names into rule bodies. If the schema
 * gains a field the allowed-keys set grows by construction.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const structFieldKeys = (struct: {
  readonly fields: Readonly<Record<string, unknown>>;
}): ReadonlySet<string> => new Set(Object.keys(struct.fields));

/**
 * Enumerate top-level keys present on `input` that are not declared by
 * `allowedKeys`. Returns one advisory finding per unknown key.
 *
 * `input` of `undefined` or non-object short-circuits to `[]`.
 *
 * @experimental This API is unstable and may change without notice.
 */
export const enumerateUnknownTopLevelKeys = (
  ruleId: string,
  severity: Severity,
  file: string,
  allowedKeys: ReadonlySet<string>,
  input: unknown,
): ReadonlyArray<AdvisoryFinding> => {
  if (isManifestJsonParseFailure(input)) {
    return [];
  }
  if (!Predicate.isReadonlyObject(input)) {
    return [];
  }
  const findings: Array<AdvisoryFinding> = [];
  for (const key of Object.keys(input)) {
    if (allowedKeys.has(key)) {
      continue;
    }
    findings.push({
      kind: "advisory",
      ruleId,
      severity,
      message:
        `${describeSchemaDocument(file)} has unrecognized top-level field '${key}'. ` +
        `The current schema does not recognize this field.`,
      location: { file },
    });
  }
  return findings;
};
