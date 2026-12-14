/**
 * CLI human and machine output contract register.
 *
 * This is deliberately indexed by every command path exposed by the real
 * Effect CLI command tree. `machine-output-contracts.test.ts` compares these
 * rows with that tree using exact equality, so adding, removing, or aliasing a
 * command requires explicit result family and liveness decisions. Subcommands
 * every extension type's command group shares are derived from the extension
 * type table that also builds those groups; every other path is named here.
 *
 * Command capabilities own modes and effects. The renderer schemas in
 * machine-output-payloads.ts own the fields of each structured result.
 * Formatter documents, schema exports, credential delivery, and external
 * standards have their own output policies.
 */

import type { ResultFamilyId } from "./machine-output-payloads.js";
import {
  extensionTypeToPlural,
  extensionTypes,
} from "@agentxm/extension-model/unstable/extensions";

type HumanOutputKind = "orientation" | "query" | "mutation" | "mixed";
type LivenessClass = "immediate" | "progress";

/** Navigation to existing evidence owners, not a second acceptance authority. */
type AssessmentAllocation =
  | { readonly kind: "query" | "exempt"; readonly reason: string }
  | { readonly kind: "standalone"; readonly evidence: string }
  | {
      readonly kind: "operation";
      readonly preflight: string;
      readonly postcondition: string;
      readonly evidence: string;
      readonly modes: string;
    };

const queryAssessment = {
  kind: "query",
  reason:
    "Report the requested observation through the family schema; no mutation postflight or implicit remote/native currency assessment. Explicit remote modes keep their declared access boundary.",
} satisfies AssessmentAllocation;
const discoveryAssessment = {
  kind: "exempt",
  reason:
    "Passive discovery or external-format delivery keeps its existing prerequisites and exact output; no workspace assessment wrapper.",
} satisfies AssessmentAllocation;

interface MachineOutputFamilyBase {
  readonly assessment: AssessmentAllocation;
  readonly completionOwner: string;
  readonly humanOutputKind: HumanOutputKind;
  readonly liveness: LivenessClass;
  readonly rationale: string;
}

type StructuredResultFamily = MachineOutputFamilyBase & {
  readonly id: ResultFamilyId;
  readonly outputClass: "structured-result";
};

type MachineOutputFamily =
  | StructuredResultFamily
  | (MachineOutputFamilyBase & { readonly id: string } & (
        | { readonly outputClass: "formatter-help" }
        | { readonly outputClass: "json-refused" }
        | { readonly outputClass: "json-schema-document" }
        | { readonly outputClass: "external-document"; readonly externalSchema: string }
      ));

export interface MachineOutputContractRow {
  readonly path: string;
  readonly family: MachineOutputFamily;
}

const helpFamily = {
  id: "formatter-help",
  assessment: discoveryAssessment,
  completionOwner: "formatter",
  outputClass: "formatter-help",
  humanOutputKind: "orientation",
  liveness: "immediate",
  rationale: "Use --help --json for a machine-readable command reference.",
} satisfies MachineOutputFamily;

const lockExportFamily = {
  id: "accepted-resolutions-cyclonedx",
  assessment: discoveryAssessment,
  completionOwner: "lock-export",
  outputClass: "external-document",
  humanOutputKind: "query",
  liveness: "immediate",
  externalSchema: "https://cyclonedx.org/schema/bom-1.6.schema.json",
  rationale: "Both output modes write a CycloneDX document.",
} satisfies MachineOutputFamily;

const planFamily = {
  id: "plan-resolution",
  assessment: {
    kind: "operation",
    preflight:
      "Feature step readiness, source authority, ownership, risk and exact-candidate revalidation.",
    postcondition:
      "Verify affected targets and retain independent commits on failure. Unchanged updates assess the selected resolution and intent only.",
    evidence:
      "OperationResolution preconditions, riskConditions, units, agentOutcomes, footprint and failure.",
    modes:
      "Preview exposes a candidate without applying; apply validates and settles each declared semantic closure. Authoring steps verify authored effects without requiring unrelated convergence.",
  },
  completionOwner: "operation-resolution",
  outputClass: "structured-result",
  humanOutputKind: "mutation",
  liveness: "progress",
  rationale: "Use --json for the outcome and individual changes, including any failures.",
} satisfies MachineOutputFamily;

const publishFamily = {
  id: "publish",
  assessment: {
    kind: "operation",
    preflight:
      "Publishing selection, authorship, eligibility, fresh Registry access, package validation and prepared-distribution revalidation.",
    postcondition:
      "Authoritative per-version upload settlement; unknown remote settlement remains indeterminate.",
    evidence: "PublishResult publicationSet, execution outcomes and recovery.",
    modes:
      "Preview performs permitted preparation without upload; apply preserves selection-wide preflight and per-upload settlement.",
  },
  completionOwner: "publish",
  outputClass: "structured-result",
  humanOutputKind: "mutation",
  liveness: "progress",
  rationale: "Use --json for each selected version, its publication status and recovery steps.",
} satisfies MachineOutputFamily;

const defineResultFamily = (input: {
  readonly id: ResultFamilyId;
  readonly assessment: AssessmentAllocation;
  readonly rationale: string;
  readonly humanOutputKind?: HumanOutputKind;
  readonly liveness: LivenessClass;
}): StructuredResultFamily => ({
  ...input,
  completionOwner: input.id,
  outputClass: "structured-result",
  humanOutputKind: input.humanOutputKind ?? "query",
});

const diagnosticReviewFamily = defineResultFamily({
  id: "diagnostic-review",
  assessment: queryAssessment,
  liveness: "immediate",
  humanOutputKind: "query",
  rationale: "Review returns the retained local record and the hash required for export.",
});

const diagnosticExportFamily = defineResultFamily({
  id: "diagnostic-export",
  assessment: {
    kind: "operation",
    preflight:
      "Diagnostic owner resolves and sanitizes the selected record and validates the output destination.",
    postcondition: "Export owner writes the selected bytes and reports the destination and digest.",
    evidence: "DiagnosticExportDocument diagnosticId, output and sha256.",
    modes: "File-output apply only; no workspace construction or extension checks.",
  },
  liveness: "immediate",
  humanOutputKind: "mutation",
  rationale: "Export writes exactly the reviewed record to a new restricted local file.",
});

const hookTestFamily = defineResultFamily({
  id: "hook-fixture-execution",
  assessment: {
    kind: "operation",
    preflight:
      "Hook-test owner validates the explicitly selected hook fixture and runtime request.",
    postcondition:
      "Report fixture execution and protocol outcomes; never infer native runtime health.",
    evidence: "Hook fixture execution document and evidence.",
    modes: "Explicit execution only; never invoked by passive local check.",
  },
  liveness: "progress",
  humanOutputKind: "mutation",
  rationale: "Results describe this fixture run. They cannot confirm invocation by an agent.",
});

const agentsListFamily = defineResultFamily({
  id: "agents-list",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists detected agents and the sources that identified them.",
});

const agentCapabilitiesFamily = defineResultFamily({
  id: "agent-capabilities",
  assessment: queryAssessment,
  liveness: "immediate",
  rationale: "Shows which extension types and locations each agent supports.",
});

const loginFamily = defineResultFamily({
  id: "login",
  assessment: {
    kind: "operation",
    preflight: "Authentication owner validates target and persistence policy.",
    postcondition:
      "Report issued session, identity availability or pending-human/expired/denied settlement.",
    evidence: "Login and device-flow result variants.",
    modes: "Apply may await a person; no fabricated session or workspace postflight.",
  },
  liveness: "progress",
  rationale: "Shows whether you signed in to the registry.",
  humanOutputKind: "mutation",
});

const logoutFamily = defineResultFamily({
  id: "logout",
  assessment: {
    kind: "operation",
    preflight: "Credential owner resolves the explicit authentication context.",
    postcondition:
      "Credential-store owner removes the selected stored credentials and reports status.",
    evidence: "LogoutDocument result.",
    modes: "Apply only; do not construct a workspace or refresh unrelated credentials.",
  },
  liveness: "progress",
  rationale: "Shows whether the stored credential was removed.",
  humanOutputKind: "mutation",
});

/**
 * Credential export writes only a raw token to stdout. `--json` is refused
 * before any credential is resolved, so the only machine document this path
 * produces is the usage error.
 */
const credentialExportFamily = {
  id: "token-read",
  assessment: queryAssessment,
  completionOwner: "token-read",
  outputClass: "json-refused",
  humanOutputKind: "query",
  liveness: "immediate",
  rationale: "Use --plain to export the token. JSON output is unavailable.",
} satisfies MachineOutputFamily;

const tokenListFamily = defineResultFamily({
  id: "token-list",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists one page of tokens.",
});

const tokenRevokeFamily = defineResultFamily({
  id: "token-revoke",
  assessment: {
    kind: "operation",
    preflight: "Token owner validates the selected identifier and fresh authorization.",
    postcondition:
      "Use authoritative revocation response; preserve protocol failure and uncertainty.",
    evidence: "TokenRevokeDocument result.",
    modes: "Apply only; no workspace postflight.",
  },
  liveness: "progress",
  rationale: "Shows whether the token was revoked.",
  humanOutputKind: "mutation",
});

const whoamiFamily = defineResultFamily({
  id: "whoami",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Shows the current registry identity.",
});

const cacheStatusFamily = defineResultFamily({
  id: "cache-status",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Shows cached archive count, size and limits.",
});

const cacheVerifyFamily = defineResultFamily({
  id: "cache-verify",
  assessment: {
    kind: "operation",
    preflight: "Archive-cache owner enumerates the selected cache and verifies integrity.",
    postcondition: "Remove only corrupt archives and report examined, valid and removed outcomes.",
    evidence: "CacheVerifyOutputSchema result.",
    modes: "Mutating verification is explicit; standalone check never invokes it.",
  },
  humanOutputKind: "mutation",
  liveness: "progress",
  rationale: "Reports how many entries were checked and how many corrupt entries were removed.",
});

const cachePruneFamily = defineResultFamily({
  id: "cache-prune",
  assessment: {
    kind: "operation",
    preflight: "Archive-cache owner resolves retention policy and candidate entries.",
    postcondition: "Report actual retention removals and remaining cache accounting.",
    evidence: "CachePruneOutputSchema result.",
    modes:
      "Apply only; the cache owner performs retention removal without workspace reconciliation.",
  },
  liveness: "progress",
  rationale: "Reports removed entries, reclaimed space and remaining cache size.",
  humanOutputKind: "mutation",
});

const discoverFamily = defineResultFamily({
  id: "discover",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists recommendations and registry availability.",
});

const inventoryFamily = defineResultFamily({
  id: "extension-inventory",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists matching extensions and their current workspace state.",
});

const localCheckFamily = defineResultFamily({
  id: "local-check",
  assessment: {
    kind: "standalone",
    evidence:
      "LocalCheckDocument selected assessments, coverage, owner findings, compatibility, projection evidence, reconciliation and verdict.",
  },
  liveness: "progress",
  rationale: "Shows which local checks ran and what they found. No downloads or runtime checks.",
});

const releaseVerificationFamily = defineResultFamily({
  id: "release-verification",
  assessment: {
    kind: "standalone",
    evidence:
      "ReleaseVerificationDocument requests, per-release expectation and its source, observed Registry facts, presence, identity and archive coverage and conclusions, and verdict.",
  },
  liveness: "progress",
  rationale: "Shows which presence, identity and archive checks ran and which passed.",
});

const extensionShowFamily = defineResultFamily({
  id: "local-inspection",
  assessment: queryAssessment,
  liveness: "progress",
  rationale:
    "Shows ownership, where to edit, why an extension is retained and what AXM could inspect.",
});

const mcpInventoryFamily: StructuredResultFamily = {
  ...inventoryFamily,
  id: "mcp-inventory",
  assessment: queryAssessment,
};

const subagentShowFamily: StructuredResultFamily = {
  ...extensionShowFamily,
  id: "subagent-show",
  assessment: queryAssessment,
  rationale: "Shows installed state. Use --render to see the compiled subagent.",
};

const registryTransitionFamily = defineResultFamily({
  id: "registry-transition",
  assessment: {
    kind: "operation",
    preflight:
      "Registry-management owner validates selection, eligibility, fresh access and observed revision.",
    postcondition:
      "Use authoritative transition settlement; a timeout after dispatch is not proof of no change.",
    evidence: "RegistryTransitionResult selection, outcomes and recovery.",
    modes:
      "Preview does not dispatch mutations; apply preserves per-action atomicity and indeterminate effects.",
  },
  liveness: "progress",
  humanOutputKind: "mutation",
  rationale:
    "Shows the registry revision and the previous and current states. AXM cannot undo this change.",
});

const helpTopicFamily = defineResultFamily({
  id: "help-topic",
  assessment: queryAssessment,
  rationale: "Returns the topic text or schema. Command paths show the same reference as --help.",
  humanOutputKind: "orientation",
  liveness: "immediate",
});

const knowledgeLintFamily = defineResultFamily({
  id: "knowledge-lint",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Reports validation findings by bundle.",
});

const knowledgeListFamily = defineResultFamily({
  id: "knowledge-list",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists the knowledge bundles available in this workspace.",
});

const knowledgeConceptGetFamily = defineResultFamily({
  id: "knowledge-concept-get",
  assessment: queryAssessment,
  liveness: "progress",
  rationale:
    "Shows the concept and revision. Use --raw for authored source or the concept.raw field in JSON.",
});

const knowledgeConceptQueryFamily = defineResultFamily({
  id: "knowledge-concept-query",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists one page of matching concepts.",
});

const knowledgeConceptResolveFamily = defineResultFamily({
  id: "knowledge-concept-resolve",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Returns the matching concept or a shortlist of candidates.",
});

const knowledgeConceptRelatedFamily = defineResultFamily({
  id: "knowledge-concept-related",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists related concepts and identifies the knowledge collection searched.",
});

const knowledgeConceptCapabilitiesFamily = defineResultFamily({
  id: "knowledge-concept-capabilities",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Shows available search features and identifies the selected knowledge collection.",
});

const lintFamily = defineResultFamily({
  id: "workspace-lint",
  assessment: {
    kind: "operation",
    preflight:
      "Lint owner chooses filesystem or staged view and effective rule policy; fix selects bounded instruction-alias normalization.",
    postcondition:
      "Plain lint reports findings; fix delegates normalization and observes remaining findings.",
    evidence: "Lint result findings and normalization evidence.",
    modes:
      "Staged is read-only; fix-preview proposes changes without applying; fix verifies only its declared normalization.",
  },
  liveness: "progress",
  rationale: "Reports findings and any fixes applied.",
  humanOutputKind: "mixed",
});

const extensionListFamily = defineResultFamily({
  id: "extension-list",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Lists installed extensions and their state. Remote filters can contact the registry.",
});

const instructionsFamily = defineResultFamily({
  id: "instructions-status",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Shows the current instruction sync settings.",
  humanOutputKind: "mixed",
});

const initFamily = defineResultFamily({
  id: "init",
  assessment: {
    kind: "operation",
    preflight:
      "The workspace owner validates absent-scope initialization or the remaining explicit instruction choice.",
    postcondition:
      "Verify declared settings and initial owned output; existing agent membership is not rewritten.",
    evidence: "Initialization result and nested operation resolution.",
    modes: "Preview is read-only; apply uses the initialization transaction, never general repair.",
  },
  liveness: "progress",
  rationale: "Use --json for detected agents and initialization results.",
  humanOutputKind: "mutation",
});

const shareFamily = defineResultFamily({
  id: "workspace-share",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Shows the repository origin and an install command for another project.",
});

const upgradeFamily = defineResultFamily({
  id: "upgrade",
  assessment: {
    kind: "operation",
    preflight: "Upgrade owner verifies release identity, trust and installer ownership.",
    postcondition:
      "Installer owner verifies the selected executable or reports failure and recovery.",
    evidence: "Upgrade result and installation evidence.",
    modes:
      "Preview does not replace the executable; apply preserves installer-specific verification, without a workspace.",
  },
  liveness: "progress",
  rationale: "Shows the installer command and any version checks.",
  humanOutputKind: "mutation",
});

const viewFamily = defineResultFamily({
  id: "registry-view",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Returns the extension details or one selected field.",
});

const visibilityEvaluationFamily = defineResultFamily({
  id: "visibility-evaluation",
  assessment: queryAssessment,
  liveness: "progress",
  rationale: "Compares configured visibility with the registry's current value.",
});

const schemaFamily = {
  id: "schema-document",
  assessment: discoveryAssessment,
  outputClass: "json-schema-document",
  humanOutputKind: "orientation",
  liveness: "immediate",
  completionOwner: "schema-discovery",
  rationale: "Shows an outline or field description. Use --json for the standalone schema.",
} satisfies MachineOutputFamily;

/** Each extension type's command group, as the command tree registers it. */
const typeRoutes = extensionTypes.map((type) => `axm ${extensionTypeToPlural[type]}`);

/** The same subcommands under every extension type's command group. */
const perTypePaths = (verbs: ReadonlyArray<string>): ReadonlyArray<string> =>
  typeRoutes.flatMap((route) => verbs.map((verb) => `${route} ${verb}`));

const formatterPaths = [
  "axm",
  "axm agents",
  "axm cache",
  "axm diagnostics",
  "axm instructions",
  "axm lock",
  "axm token",
  ...typeRoutes,
];

const planPaths = [
  ...perTypePaths(["install", "update", "uninstall", "enable", "disable", "new"]),
  "axm enable",
  "axm disable",
  "axm adopt",
  "axm agents add",
  "axm agents remove",
  "axm demote",
  "axm fork",
  "axm hooks configure",
  "axm hooks import",
  "axm hooks export",
  "axm install",
  "axm mcps add",
  "axm mcps adopt",
  "axm mcps import",
  "axm migrate",
  "axm packs add",
  "axm packs remove",
  "axm packs unpack",
  "axm instructions adopt",
  "axm instructions disable",
  "axm instructions enable",
  "axm skills handoff",
  "axm skills import",
  "axm subagents import",
  "axm sync",
  "axm uninstall",
  "axm update",
  "axm version",
];

const publishPaths = ["axm publish", ...perTypePaths(["publish"])];

const rowsFor = (
  family: MachineOutputFamily,
  paths: ReadonlyArray<string>,
): ReadonlyArray<MachineOutputContractRow> => paths.map((path) => ({ path, family }));

export const MACHINE_OUTPUT_CONTRACT_ROWS: ReadonlyArray<MachineOutputContractRow> = [
  ...rowsFor(helpFamily, formatterPaths),
  ...rowsFor(schemaFamily, ["axm schema"]),
  ...rowsFor(lockExportFamily, ["axm lock export"]),
  ...rowsFor(helpFamily, ["axm visibility"]),
  ...rowsFor(helpFamily, ["axm knowledge concepts"]),
  ...rowsFor(planFamily, planPaths),
  ...rowsFor(hookTestFamily, ["axm hooks test"]),
  ...rowsFor(registryTransitionFamily, [
    "axm yank",
    "axm unyank",
    "axm deprecate",
    "axm undeprecate",
    "axm archive",
    "axm unarchive",
    "axm visibility set",
    "axm visibility reconcile",
  ]),
  ...rowsFor(publishFamily, publishPaths),
  ...rowsFor(agentsListFamily, ["axm agents list"]),
  ...rowsFor(agentCapabilitiesFamily, ["axm agents capabilities"]),
  ...rowsFor(loginFamily, ["axm login"]),
  ...rowsFor(logoutFamily, ["axm logout"]),
  ...rowsFor(credentialExportFamily, ["axm token show"]),
  ...rowsFor(tokenListFamily, ["axm token list"]),
  ...rowsFor(tokenRevokeFamily, ["axm token revoke"]),
  ...rowsFor(whoamiFamily, ["axm whoami"]),
  ...rowsFor(diagnosticReviewFamily, ["axm diagnostics show"]),
  ...rowsFor(diagnosticExportFamily, ["axm diagnostics export"]),
  ...rowsFor(cacheStatusFamily, ["axm cache status"]),
  ...rowsFor(cacheVerifyFamily, ["axm cache verify"]),
  ...rowsFor(cachePruneFamily, ["axm cache prune"]),
  ...rowsFor(discoverFamily, ["axm discover"]),
  ...rowsFor(inventoryFamily, [
    "axm hooks list",
    "axm packs list",
    "axm rules list",
    "axm skills list",
    "axm subagents list",
  ]),
  ...rowsFor(mcpInventoryFamily, ["axm mcps list"]),
  ...rowsFor(extensionShowFamily, [
    "axm hooks show",
    "axm knowledge show",
    "axm mcps show",
    "axm rules show",
    "axm skills show",
  ]),
  ...rowsFor(subagentShowFamily, ["axm subagents show"]),
  ...rowsFor(extensionShowFamily, ["axm show", "axm packs show"]),
  ...rowsFor(localCheckFamily, [
    "axm check",
    ...extensionTypes.map((type) => `axm ${extensionTypeToPlural[type]} check`),
  ]),
  ...rowsFor(helpTopicFamily, ["axm help"]),
  ...rowsFor(knowledgeLintFamily, ["axm knowledge lint"]),
  ...rowsFor(knowledgeListFamily, ["axm knowledge list"]),
  ...rowsFor(knowledgeConceptResolveFamily, ["axm knowledge concepts resolve"]),
  ...rowsFor(knowledgeConceptQueryFamily, ["axm knowledge concepts query"]),
  ...rowsFor(knowledgeConceptGetFamily, ["axm knowledge concepts get"]),
  ...rowsFor(knowledgeConceptRelatedFamily, ["axm knowledge concepts related"]),
  ...rowsFor(knowledgeConceptCapabilitiesFamily, ["axm knowledge concepts capabilities"]),
  ...rowsFor(lintFamily, ["axm lint"]),
  ...rowsFor(extensionListFamily, ["axm list"]),
  ...rowsFor(instructionsFamily, ["axm instructions status"]),
  ...rowsFor(initFamily, ["axm init"]),
  ...rowsFor(shareFamily, ["axm share"]),
  ...rowsFor(upgradeFamily, ["axm upgrade"]),
  ...rowsFor(viewFamily, ["axm view"]),
  ...rowsFor(releaseVerificationFamily, ["axm verify"]),
  ...rowsFor(visibilityEvaluationFamily, ["axm visibility status"]),
];
