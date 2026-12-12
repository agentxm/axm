/**
 * Catalog entries, standards, and predicates for agent capabilities and registry types.
 *
 * @experimental This API is unstable and may change without notice.
 */

export {
  CATALOG_EXTENSION_TYPES,
  type CatalogExtensionType,
  CatalogExtensionTypeSchema,
  type DocLink,
  DocLinkSchema,
  type ExtensionTypeCatalog,
  ExtensionTypeCatalogSchema,
  type ExtensionTypeDefinition,
  ExtensionTypeDefinitionSchema,
  LEAF_EXTENSION_TYPES,
  type LeafExtensionType,
  LeafExtensionTypeSchema,
  type Standard,
  StandardSchema,
  type Url,
  UrlSchema,
  isCatalogExtensionType,
  isLeafExtensionType,
} from "./schema.js";
export { EXTENSION_TYPES, EXTENSION_TYPES_BY_ID } from "./catalog.js";
export {
  getExtensionTypeDefinition,
  getStandardForExtensionType,
  isSpecTracked,
} from "./derive.js";
export { STANDARDS } from "./standards.js";
