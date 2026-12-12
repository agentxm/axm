/**
 * Workspace linting over working tree or staged content. Admit a request
 * before running the selected view, then query it or apply determined repairs.
 *
 * @packageDocumentation
 */
export { type LintView } from "./catalog-contexts.js";
export { lintSelectedSubjects } from "./run/lint-selected-subjects.js";

// `--json` document schema + derived types
export {
  LintJsonDocumentSchema,
  type LintJsonDocument,
} from "./json-schema.js";
export { type FindingCounts, type RenderedFinding } from "./runner.js";
export { DETERMINED_REPAIR_RULE_IDS } from "./run/settings.js";

// Rule catalogs and their stable metadata.
export { allCatalogErrorRuleIds, allCatalogRuleIds } from "./catalog/index.js";

// Lint-run policy: root resolution, settings-derived configuration,
// determined repairs, staged Git-index input, and path remapping.
export { LintStagingFailed } from "./run/errors.js";

// The lint application API: admit a request, then report the workspace's
// facts (or repair the determined ones first).
export {
  LintWorkspace,
  lintSelectionRoot,
  lintSelectionLayer,
  type LintSelection,
  type LintWorkspaceResult,
} from "./run/lint-workspace.js";

// Dependents' inferred types name these, so their declaration emit must be
// able to; knip skips exports tagged public.
/** @public */
export type { LintWorkspaceRequirements } from "./run/lint-workspace.js";
