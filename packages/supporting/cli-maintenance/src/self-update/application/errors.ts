/**
 * Typed failures for the self-update capability. The producer owns the
 * category choice and the user-facing sentence; the application boundary
 * converts the carried fields into its error envelope verbatim.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Schema from "effect/Schema";

/**
 * The categories a self-update failure uses, a subset of the application's
 * error codes. This policy layer may not import their owner, so the
 * application's conversion is where a category outside that set fails to
 * compile.
 */
const UpgradeFailureCategory = Schema.Literals([
  "validation",
  "rate_limit",
  "not_found",
  "unavailable",
  "internal",
  "network",
  "timeout",
]);

/**
 * The suggested-action fields this capability writes. This policy layer may
 * not import the envelope's suggestion type, so the application's conversion
 * is where a field outside that type, or of another type, fails to compile.
 */
const CarriedSuggestedActionSchema = Schema.Struct({
  description: Schema.String,
  cmd: Schema.optional(Schema.String),
  url: Schema.optional(Schema.String),
});

/**
 * A self-update step could not proceed. The carried fields mirror the
 * application error envelope's inputs 1:1: `category` selects the code and
 * `detail`, `suggestions`, and `cause` carry over verbatim.
 */
export class UpgradeFailed extends Schema.TaggedError<UpgradeFailed>()("UpgradeFailed", {
  category: UpgradeFailureCategory,
  detail: Schema.String,
  step: Schema.optional(Schema.String),
  backupPath: Schema.optional(Schema.String),
  suggestions: Schema.optional(Schema.Array(CarriedSuggestedActionSchema)),
  cause: Schema.optional(Schema.Unknown),
}) {}
