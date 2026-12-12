/**
 * Derivation helpers for the extension type catalog.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { EXTENSION_TYPES_BY_ID } from "./catalog.js";
import type { CatalogExtensionType, ExtensionTypeDefinition, Standard } from "./schema.js";

/**
 * Look up the definition of a known catalog type. Check untrusted values with
 * isCatalogExtensionType first.
 *
 * @example
 * ```ts
 * import { getExtensionTypeDefinition } from "@agentxm/extension-model/unstable/extension-types";
 * getExtensionTypeDefinition("skill").docs;
 * ```
 *
 * @experimental
 */
export const getExtensionTypeDefinition = (id: CatalogExtensionType): ExtensionTypeDefinition =>
  EXTENSION_TYPES_BY_ID[id];

/**
 * Return the governing standard for a known catalog type or null when it has none.
 *
 * @example
 * ```ts
 * import { getStandardForExtensionType } from "@agentxm/extension-model/unstable/extension-types";
 * getStandardForExtensionType("hook"); // null
 * ```
 *
 * @experimental
 */
export const getStandardForExtensionType = (id: CatalogExtensionType): Standard | null =>
  getExtensionTypeDefinition(id).standard;

/**
 * Check whether a known catalog type has a governing standard.
 *
 * @example
 * ```ts
 * import { isSpecTracked } from "@agentxm/extension-model/unstable/extension-types";
 * isSpecTracked("skill"); // true
 * ```
 *
 * @experimental
 */
export const isSpecTracked = (id: CatalogExtensionType): boolean =>
  getStandardForExtensionType(id) !== null;
