import * as Schema from "effect/Schema";

import {
  extensionSourceFamilies,
  extensionTypesInstallableFrom,
  toExtensionType,
  toExtensionTypePlural,
} from "./common.js";

export const installableExtensionTypes = extensionSourceFamilies
  .flatMap((family) => extensionTypesInstallableFrom(family))
  .filter((type, index, types) => types.indexOf(type) === index);

export const installableExtensionTypePluralSegments =
  installableExtensionTypes.map(toExtensionTypePlural);

export const InstallableExtensionTypeSchema = Schema.Literals(installableExtensionTypes).annotate({
  identifier: "InstallableExtensionType",
  title: "Installable Extension Type",
  description: "Extension types supported by install-oriented CLI and registry flows.",
});

export const InstallableExtensionTypePluralSchema = Schema.Literals(
  installableExtensionTypePluralSegments,
).annotate({
  identifier: "InstallableExtensionTypePlural",
  title: "Installable Extension Type (Plural)",
  description:
    "Plural extension type segments supported by install-oriented CLI and registry flows.",
});

export type InstallableExtensionType = typeof InstallableExtensionTypeSchema.Type;
export type InstallableExtensionTypePlural = typeof InstallableExtensionTypePluralSchema.Type;

/**
 * Narrow an input to the ID of a type admitted by at least one installation source.
 *
 * @example
 * ```ts
 * import { isInstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
 * isInstallableExtensionType("skill"); // true
 * ```
 */
export const isInstallableExtensionType = Schema.is(InstallableExtensionTypeSchema);

/**
 * Narrow an input to a plural route segment accepted by installation commands.
 *
 * @example
 * ```ts
 * import { isInstallableExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/installable-types";
 * isInstallableExtensionTypePlural("skills"); // true
 * ```
 */
export const isInstallableExtensionTypePlural = Schema.is(InstallableExtensionTypePluralSchema);

/**
 * Convert a validated, installable route segment to its singular type ID.
 *
 * @example
 * ```ts
 * import { toInstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
 * toInstallableExtensionType("mcps"); // "mcp-server"
 * ```
 */
export const toInstallableExtensionType = (
  segment: InstallableExtensionTypePlural,
): InstallableExtensionType => toExtensionType(segment);

/**
 * Convert a validated, installable type ID to its plural route segment.
 *
 * @example
 * ```ts
 * import { toInstallableExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions/installable-types";
 * toInstallableExtensionTypePlural("mcp-server"); // "mcps"
 * ```
 */
export const toInstallableExtensionTypePlural = (
  type: InstallableExtensionType,
): InstallableExtensionTypePlural => toExtensionTypePlural(type);
