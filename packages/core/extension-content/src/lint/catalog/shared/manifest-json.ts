/**
 * Shared loose-manifest JSON helpers.
 *
 * Workspace lint parses installed manifests before per-extension rules run.
 * The parsed value must stay raw JSON, not a schema-decoded manifest, so
 * `*-keys-recognized` rules can still see excess top-level fields.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { describeSchemaDocument } from "../../describe-document.js";
import type { AdvisoryFinding, Severity } from "../../rule.js";

export interface ManifestJsonParseFailure {
  readonly _tag: "ManifestJsonParseFailure";
  readonly file: string;
}

/**
 * Mark a file whose JSON could not be parsed for later lint reporting.
 *
 * @example
 * ```ts
 * import { makeManifestJsonParseFailure } from "@agentxm/extension-content/lint"
 *
 * makeManifestJsonParseFailure("skill.json")
 * ```
 */
export const makeManifestJsonParseFailure = (file: string): ManifestJsonParseFailure => ({
  _tag: "ManifestJsonParseFailure",
  file,
});

/**
 * Recognize the parse failure marker only when it carries a file name.
 *
 * @example
 * ```ts
 * import { isManifestJsonParseFailure } from "@agentxm/extension-content/lint"
 *
 * const file = (input: unknown) => isManifestJsonParseFailure(input) ? input.file : undefined
 * ```
 */
export const isManifestJsonParseFailure = (value: unknown): value is ManifestJsonParseFailure => {
  if (value === null || typeof value !== "object") {
    return false;
  }
  return (
    "_tag" in value &&
    value._tag === "ManifestJsonParseFailure" &&
    "file" in value &&
    typeof value.file === "string"
  );
};

/**
 * Explain a syntax failure at the requested rule location.
 *
 * @example
 * ```ts
 * import { manifestJsonParseFailureToFinding, makeManifestJsonParseFailure } from "@agentxm/extension-content/lint"
 *
 * const failure = makeManifestJsonParseFailure("skill.json")
 * manifestJsonParseFailureToFinding("skill/schema", "error", "skill.json", failure)
 * ```
 */
export const manifestJsonParseFailureToFinding = (
  ruleId: string,
  severity: Severity,
  file: string,
  input: ManifestJsonParseFailure,
): AdvisoryFinding => ({
  kind: "advisory",
  ruleId,
  severity,
  message: `${describeSchemaDocument(file)} contains invalid JSON. Edit \`${input.file}\` and fix the JSON syntax.`,
  location: { file },
});
