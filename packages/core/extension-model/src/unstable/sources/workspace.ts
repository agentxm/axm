/**
 * Check whether a settings source value is the literal workspace discriminator. Use
 * parseInputPattern for complete workspace locators.
 *
 * @example
 * ```ts
 * import { isWorkspaceSourceLocator } from "@agentxm/extension-model/unstable/sources/workspace";
 * isWorkspaceSourceLocator("workspace"); // true
 * ```
 *
 * @experimental
 */
export const isWorkspaceSourceLocator = (source: string): boolean => source === "workspace";
