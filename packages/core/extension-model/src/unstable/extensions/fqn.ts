/**
 * Fully qualified name (FQN) parsing and formatting for 3-segment extension names.
 *
 * FQN format: `@owner/type-plural/name` (e.g., `@acme/skills/code-review`)
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Data from "effect/Data";
import * as Result from "effect/Result";
import { parseExtensionFqnParts, toExtensionTypePlural, type ExtensionFqnParts } from "./common.js";

/**
 * Failure produced when an FQN string does not match the canonical
 * `@owner/type-plural/name` shape.
 *
 * @experimental This API is unstable and may change without notice.
 */
export class FqnInvalidError extends Data.TaggedError("FqnInvalidError")<{
  readonly input: string;
}> {}

/**
 * Parse a 3-segment FQN string into its parts.
 *
 * Pure synchronous validation — yield the Result in `Effect.gen` to bridge
 * failures into the surrounding error channel, or pattern-match on it directly
 * for synchronous callers.
 * Invalid input produces a failed Result carrying FqnInvalidError.
 *
 * @example
 * ```ts
 * import { parseFqn } from "@agentxm/extension-model/unstable/extensions/fqn";
 * parseFqn("@acme/skills/review");
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const parseFqn = (input: string): Result.Result<ExtensionFqnParts, FqnInvalidError> => {
  const parsed = parseExtensionFqnParts(input);
  return parsed === undefined
    ? Result.fail(new FqnInvalidError({ input }))
    : Result.succeed(parsed);
};

/**
 * Parse a schema-validated FQN, throwing as a defect on failure.
 *
 * Use only at call sites where the input has already been validated against
 * an FQN schema (e.g., manifest dependency keys, lockfile resolved maps).
 * A failure here is an invariant violation, not a user error — inside
 * `Effect.gen`, the synchronous throw surfaces as `Cause.Die`.
 *
 * @example
 * ```ts
 * import { parseFqnOrThrow } from "@agentxm/extension-model/unstable/extensions/fqn";
 * parseFqnOrThrow("@acme/skills/review");
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const parseFqnOrThrow = (input: string): ExtensionFqnParts =>
  Result.getOrThrowWith(parseFqn(input), (error) => error);

/**
 * Format a parsed FQN back into a string.
 *
 * @example
 * ```ts
 * import { formatFqn, parseFqnOrThrow } from "@agentxm/extension-model/unstable/extensions/fqn";
 * formatFqn(parseFqnOrThrow("@acme/skills/review"));
 * ```
 *
 * @experimental This API is unstable and may change without notice.
 */
export const formatFqn = (fqn: ExtensionFqnParts): string =>
  `${fqn.owner}/${toExtensionTypePlural(fqn.type)}/${fqn.name}`;
