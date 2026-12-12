/**
 * Agent-agnostic extension type catalog schemas.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Schema from "effect/Schema";
import type { ExtensionType } from "../extensions/common.js";

// The placement axis lives on EXTENSION_TYPE_TABLE; the derived unions are
// re-exported here so catalog consumers reach the whole type vocabulary through
// one module without loading unrelated runtime schemas.
export type {
  PerAgentType,
  WorkspaceCapabilityKey,
  WorkspaceCapabilityType,
} from "../extensions/common.js";

/** @experimental This API is unstable and may change without notice. */
export const LEAF_EXTENSION_TYPES = [
  "skill",
  "mcp-server",
  "subagent",
  "rule",
  "hook",
] as const satisfies ReadonlyArray<Exclude<ExtensionType, "pack" | "knowledge">>;

/** @experimental This API is unstable and may change without notice. */
export const LeafExtensionTypeSchema = Schema.Literals(LEAF_EXTENSION_TYPES).annotate({
  identifier: "LeafExtensionType",
  title: "Leaf Extension Type",
  description: "Installable extension type excluding packs.",
});

export type LeafExtensionType = typeof LeafExtensionTypeSchema.Type;

/**
 * Narrow an input to a type with an agent capability. Packs and Knowledge bundles have no
 * such slot.
 *
 * @example
 * ```ts
 * import { isLeafExtensionType } from "@agentxm/extension-model/unstable/extension-types";
 * isLeafExtensionType("knowledge"); // false
 * ```
 */
export const isLeafExtensionType = Schema.is(LeafExtensionTypeSchema);

/** Registry/package extension types, including workspace-only knowledge bundles. */
export const CATALOG_EXTENSION_TYPES = [
  ...LEAF_EXTENSION_TYPES,
  "knowledge",
] as const satisfies ReadonlyArray<Exclude<ExtensionType, "pack">>;

/** @experimental This API is unstable and may change without notice. */
export const CatalogExtensionTypeSchema = Schema.Literals(CATALOG_EXTENSION_TYPES).annotate({
  identifier: "CatalogExtensionType",
  title: "Catalog Extension Type",
  description: "Non-pack extension types represented by the AgentXM registry.",
});

export type CatalogExtensionType = typeof CatalogExtensionTypeSchema.Type;

/**
 * Narrow an input to a catalog type. This includes Knowledge bundles and excludes Packs.
 *
 * @example
 * ```ts
 * import { isCatalogExtensionType } from "@agentxm/extension-model/unstable/extension-types";
 * isCatalogExtensionType("knowledge"); // true
 * ```
 */
export const isCatalogExtensionType = Schema.is(CatalogExtensionTypeSchema);

/** @experimental This API is unstable and may change without notice. */
export const UrlSchema = Schema.NonEmptyString.pipe(
  Schema.check(
    Schema.makeFilter((value: string) =>
      URL.canParse(value) ? undefined : `Expected URL, got ${value}`,
    ),
  ),
).annotate({
  identifier: "Url",
  title: "URL",
  description: "Absolute URL string.",
  examples: ["https://example.com/docs"],
});

/** @experimental This API is unstable and may change without notice. */
export type Url = Schema.Schema.Type<typeof UrlSchema>;

/** @experimental This API is unstable and may change without notice. */
export const StandardSchema = Schema.Struct({
  id: Schema.NonEmptyString,
  name: Schema.NonEmptyString,
  url: UrlSchema,
}).annotate({
  identifier: "Standard",
  title: "Standard",
  description: "Open standard that is authoritative for an extension type's capability.",
});

/** @experimental This API is unstable and may change without notice. */
export type Standard = Schema.Schema.Type<typeof StandardSchema>;

/** @experimental This API is unstable and may change without notice. */
export const DocLinkSchema = Schema.Struct({
  label: Schema.NonEmptyString,
  url: UrlSchema,
}).annotate({
  identifier: "DocLink",
  title: "Documentation Link",
  description: "Documentation reference for an agent or capability.",
});

/** @experimental This API is unstable and may change without notice. */
export type DocLink = Schema.Schema.Type<typeof DocLinkSchema>;

/** @experimental This API is unstable and may change without notice. */
export const ExtensionTypeDefinitionSchema = Schema.Struct({
  id: CatalogExtensionTypeSchema,
  summary: Schema.NonEmptyString,
  description: Schema.NonEmptyString,
  standard: Schema.NullOr(StandardSchema),
  docs: Schema.Array(DocLinkSchema).check(
    Schema.makeFilter((docs) =>
      docs.length > 0 ? true : "Every catalog entry needs at least one doc link",
    ),
  ),
})
  .annotate({
    identifier: "ExtensionTypeDefinition",
    title: "Extension Type Definition",
    description: "Agent-agnostic catalog entry describing one leaf extension type's capability.",
  })
  .check(
    Schema.makeFilter((definition) =>
      definition.standard === null ||
      definition.docs.every((doc) => doc.url !== definition.standard?.url)
        ? true
        : "Doc links must be distinct from the governing standard's url",
    ),
  );

/** @experimental This API is unstable and may change without notice. */
export type ExtensionTypeDefinition = Schema.Schema.Type<typeof ExtensionTypeDefinitionSchema>;

/** @experimental This API is unstable and may change without notice. */
export const ExtensionTypeCatalogSchema = Schema.Struct({
  skill: ExtensionTypeDefinitionSchema,
  "mcp-server": ExtensionTypeDefinitionSchema,
  subagent: ExtensionTypeDefinitionSchema,
  rule: ExtensionTypeDefinitionSchema,
  hook: ExtensionTypeDefinitionSchema,
  knowledge: ExtensionTypeDefinitionSchema,
} satisfies Record<CatalogExtensionType, typeof ExtensionTypeDefinitionSchema>).annotate({
  identifier: "ExtensionTypeCatalog",
  title: "Extension Type Catalog",
  description: "Agent-agnostic catalog keyed by leaf extension type.",
});

export type ExtensionTypeCatalog = typeof ExtensionTypeCatalogSchema.Type;
