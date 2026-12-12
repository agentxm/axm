import * as Schema from "effect/Schema";

export const SLUG_PATTERN_SOURCE = "[a-z0-9_](?:[a-z0-9_-]*[a-z0-9_])?";
export const HANDLE_PATTERN_SOURCE = `@${SLUG_PATTERN_SOURCE}`;

export const SLUG_PATTERN = new RegExp(`^${SLUG_PATTERN_SOURCE}$`, "u");
export const HANDLE_PATTERN = new RegExp(`^${HANDLE_PATTERN_SOURCE}$`, "u");

export const SlugSchema = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(SLUG_PATTERN, {
      message: "Expected a valid slug (lowercase alphanumeric, hyphens, and underscores)",
    }),
  ),
  Schema.annotate({
    identifier: "Slug",
    title: "Slug",
    description: "A short name using lowercase letters, numbers, hyphens, and underscores.",
    examples: ["my-org", "user_name"],
    message: "Expected a valid slug (e.g., my-org)",
  }),
  Schema.brand("Slug"),
);

export type Slug = Schema.Schema.Type<typeof SlugSchema>;

export const HandleSchema = Schema.String.pipe(
  Schema.check(
    Schema.isPattern(HANDLE_PATTERN, {
      message: "Expected a valid handle starting with @ (e.g., @my-org)",
    }),
  ),
  Schema.annotate({
    identifier: "Handle",
    title: "Handle",
    description: "A unique username or organization name starting with @, like @my-org.",
    examples: ["@my-org", "@username"],
    message: "Expected a valid handle (e.g., @my-org)",
  }),
  Schema.brand("Handle"),
);

export type Handle = Schema.Schema.Type<typeof HandleSchema>;

/**
 * Decode a canonical owner handle. Throws on invalid syntax, including a missing @ prefix.
 *
 * @example
 * ```ts
 * import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
 * decodeHandleSync("@acme");
 * ```
 */
export const decodeHandleSync = Schema.decodeUnknownSync(HandleSchema);
/**
 * Decode a bare slug. Throws on invalid syntax, including an @ prefix or uppercase letters.
 *
 * @example
 * ```ts
 * import { decodeSlugSync } from "@agentxm/extension-model/unstable/extensions/handle";
 * decodeSlugSync("acme");
 * ```
 */
export const decodeSlugSync = Schema.decodeUnknownSync(SlugSchema);

/**
 * Prefix a validated bare slug with @. A malformed slug violates the input invariant and
 * throws.
 *
 * @example
 * ```ts
 * import { handleFromSlug, decodeSlugSync } from "@agentxm/extension-model/unstable/extensions/handle";
 * handleFromSlug(decodeSlugSync("acme")); // "@acme"
 * ```
 */
export const handleFromSlug = (slug: Slug): Handle => decodeHandleSync(`@${slug}`);

/**
 * Remove the @ prefix from a validated handle. Throws if the remaining slug is invalid.
 *
 * @example
 * ```ts
 * import { slugFromHandle, decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
 * slugFromHandle(decodeHandleSync("@acme")); // "acme"
 * ```
 */
export const slugFromHandle = (handle: Handle): Slug => decodeSlugSync(handle.slice(1));

/**
 * Trim, lowercase and validate a bare slug. Throws if the normalized value is invalid.
 *
 * @example
 * ```ts
 * import { normalizeSlug } from "@agentxm/extension-model/unstable/extensions/handle";
 * normalizeSlug(" ACME "); // "acme"
 * ```
 */
export const normalizeSlug = (slug: string): Slug => decodeSlugSync(slug.trim().toLowerCase());

/**
 * Trim, lowercase and validate an owner handle. Throws on a missing @ prefix or other invalid
 * syntax.
 *
 * @example
 * ```ts
 * import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions/handle";
 * normalizeHandle(" @ACME "); // "@acme"
 * ```
 */
export const normalizeHandle = (handle: string): Handle =>
  decodeHandleSync(handle.trim().toLowerCase());
