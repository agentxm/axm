/**
 * Recovery-evidence registry for shipped lint errors and operation blockers.
 * The registry is deliberately test-only: product code owns the executable
 * identifier inventories, while this suite requires every identifier to name
 * its recovery owner and the executable evidence that restores it.
 */

import * as nodeFs from "node:fs";
import * as nodePath from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { allCatalogErrorRuleIds } from "@agentxm/workspace-features/linting";
import {
  aggregateOwnershipUnits,
  INCOMPLETE_DESIRED_STATE_BLOCKER_ID,
  type AggregateOwnershipUnitId,
} from "@agentxm/workspace-kernel/projection";
import { syncRecoveryIdentifiers } from "@agentxm/workspace-kernel/reconciliation";
import { packUninstallRecoveryIdentifiers } from "@agentxm/extension-kinds/packs";

type RecoveryOwner = "sync" | "intent-command" | "direct-correction" | "manual-preservation";

interface RecoveryConformanceEntry {
  readonly id: string;
  readonly recoveryOwner: RecoveryOwner;
  readonly evidence: ReadonlyArray<string>;
}

const makeEntry = (
  id: string,
  options: { readonly owner: RecoveryOwner; readonly evidence: ReadonlyArray<string> },
): RecoveryConformanceEntry => ({ id, recoveryOwner: options.owner, evidence: options.evidence });

// Every manifest rule of every package catalog, Knowledge's envelope included,
// has satisfied, violated, and inapplicable evidence beside its owner.
const manifestEnvelopeEvidence =
  "packages/core/extension-content/src/lint/catalog/manifest-envelope-conformance.test.ts";
const knowledgeEnvelopeSuffixes = new Set([
  "manifest-present",
  "manifest-schema-valid",
  "manifest-keys-recognized",
]);
// Knowledge diagnostic rules share one factory that turns an inspection
// diagnostic into a finding; inspecting content produces the diagnostic.
const knowledgeDiagnosticMappingEvidence =
  "packages/core/workspace-features/src/linting/catalog/knowledge.test.ts";
const knowledgeInspectionSpecCodes = new Set([
  "missing-root-index",
  "missing-type",
  "invalid-frontmatter",
  "dangerous-uri",
  "detected-secret",
  "invalid-index",
  "invalid-log",
  "escaping-resource",
  "invalid-status",
  "missing-frontmatter",
  "superseded-timestamp",
  "superseded-citations",
  "missing-index-heading",
  "unexpected-log-frontmatter",
  "unordered-log-dates",
]);
const knowledgeInspectionTestCodes = new Set([
  "unsupported-okf-version",
  "case-collision",
  "escaping-resource",
  "invalid-sources",
  "invalid-generated",
  "invalid-verified",
  "invalid-status",
  "invalid-stale-after",
  "invalid-attestation",
]);

const packageLintEvidence = (id: string): ReadonlyArray<string> => {
  if (!id.startsWith("knowledge/")) return [manifestEnvelopeEvidence];
  const code = id.slice("knowledge/".length);
  if (knowledgeEnvelopeSuffixes.has(code)) return [manifestEnvelopeEvidence];
  return [
    knowledgeDiagnosticMappingEvidence,
    ...(knowledgeInspectionSpecCodes.has(code)
      ? ["packages/core/extension-content/src/knowledge/diagnostics-name-their-rule-set.spec.ts"]
      : []),
    ...(knowledgeInspectionTestCodes.has(code)
      ? ["packages/core/extension-content/src/knowledge/okf.test.ts"]
      : []),
  ];
};

const packageLintErrorIds = [
  "skill/skill-md-present",
  "skill/manifest-present",
  "skill/frontmatter-parseable",
  "skill/frontmatter-standard-valid",
  "skill/manifest-schema-valid",
  "skill/manifest-keys-recognized",
  "pack/manifest-present",
  "pack/manifest-schema-valid",
  "pack/manifest-keys-recognized",
  "subagent/manifest-present",
  "subagent/manifest-schema-valid",
  "subagent/manifest-keys-recognized",
  "mcp-server/manifest-present",
  "mcp-server/manifest-schema-valid",
  "mcp-server/manifest-keys-recognized",
  "hook/manifest-present",
  "hook/manifest-schema-valid",
  "hook/manifest-keys-recognized",
  "hook/native-bindings-supported",
  "hook/referenced-files-exist",
  "rule/manifest-present",
  "rule/manifest-schema-valid",
  "rule/manifest-keys-recognized",
  "knowledge/manifest-present",
  "knowledge/manifest-schema-valid",
  "knowledge/manifest-keys-recognized",
  "knowledge/bundle-too-large",
  "knowledge/file-too-large",
  "knowledge/invalid-tags",
  "knowledge/missing-root-index",
  "knowledge/missing-okf-version",
  "knowledge/symbolic-link",
  "knowledge/too-many-files",
  "knowledge/unsupported-okf-version",
  "knowledge/missing-type",
  "knowledge/invalid-frontmatter",
  "knowledge/case-collision",
  "knowledge/dangerous-uri",
  "knowledge/detected-secret",
  "knowledge/unsafe-path",
  "knowledge/invalid-index",
  "knowledge/invalid-log",
  "knowledge/invalid-resource",
  "knowledge/escaping-resource",
  "knowledge/invalid-sources",
  "knowledge/invalid-generated",
  "knowledge/invalid-verified",
  "knowledge/invalid-status",
  "knowledge/invalid-stale-after",
  "knowledge/invalid-attestation",
  "knowledge/missing-frontmatter",
  "knowledge/superseded-timestamp",
  "knowledge/superseded-citations",
  "knowledge/missing-index-heading",
  "knowledge/unexpected-log-frontmatter",
  "knowledge/unordered-log-dates",
] as const;

const packageLintEntries = packageLintErrorIds.map((id) =>
  makeEntry(id, {
    owner: "direct-correction",
    evidence: packageLintEvidence(id),
  }),
);

const workspaceEvidence = [
  "packages/core/workspace-features/src/linting/catalog/workspace/workspace-rule-conformance.test.ts",
] as const;

const aggregateCoverage = {
  "rule:instructions-region": [
    "packages/core/extension-kinds/src/instructions/manager.graph-projection.test.ts",
  ],
  "hook:agent-hook-entries": [
    "packages/core/extension-kinds/src/hooks/manager.graph-projection.test.ts",
  ],
  "knowledge:discovery-region": [
    "packages/core/extension-kinds/src/knowledge/manager.graph-projection.test.ts",
  ],
} as const satisfies Readonly<Partial<Record<AggregateOwnershipUnitId, ReadonlyArray<string>>>>;

const workspaceLintEntries: ReadonlyArray<RecoveryConformanceEntry> = [
  makeEntry("workspace/initialized", {
    owner: "intent-command",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/settings-schema-valid", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/settings-keys-recognized", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/lockfile-valid", {
    owner: "sync",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/desired-state-reconcilable", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/axm-skill-compatible", {
    owner: "sync",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/agents-recognized", {
    owner: "intent-command",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/instructions-source-present", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/projection-ownership-valid", {
    owner: "direct-correction",
    evidence: [
      "packages/core/workspace-features/src/linting/catalog/workspace/workspace-rule-conformance.test.ts",
      "packages/core/workspace-features/src/sync/invalid-ownership-markers-block-reconciliation.spec.ts",
    ],
  }),
  makeEntry("workspace/skills-declarations-valid", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/packs-declarations-valid", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/packs-shared-members-distributable", {
    owner: "direct-correction",
    evidence: [
      "packages/core/workspace-features/src/linting/catalog/workspace/workspace-rule-conformance.test.ts",
    ],
  }),
  makeEntry("workspace/configured-but-not-installed", {
    owner: "sync",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/knowledge-state-valid", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/skills-lockfile-aligned", {
    owner: "sync",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/source-endpoints-aligned", {
    owner: "direct-correction",
    evidence: [
      "packages/core/workspace-features/src/linting/catalog/workspace/conformance/reconciliation/test-helpers.ts",
    ],
  }),
  makeEntry("workspace/skills-integrity-valid", {
    owner: "sync",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/skills-artifacts-correct", {
    owner: "sync",
    evidence: workspaceEvidence,
  }),
  makeEntry("workspace/packs-dependencies-resolved", {
    owner: "direct-correction",
    evidence: workspaceEvidence,
  }),
];

const syncEntries: ReadonlyArray<RecoveryConformanceEntry> = [
  makeEntry("pack:manifest-divergence", {
    owner: "sync",
    evidence: [
      "packages/core/workspace-features/src/sync/preserves-configuration-and-resolutions.spec.ts",
      "packages/core/workspace-features/src/sync/reaccepts-desired-state-without-a-lockfile.spec.ts",
    ],
  }),
  makeEntry("extension:constraint-mismatch", {
    owner: "sync",
    evidence: [
      "packages/core/workspace-kernel/src/workspace-state/workspace/effective-constraint-has-one-owner.spec.ts",
      "packages/core/workspace-features/src/sync/preserves-configuration-and-resolutions.spec.ts",
    ],
  }),
  makeEntry(INCOMPLETE_DESIRED_STATE_BLOCKER_ID, {
    owner: "direct-correction",
    evidence: [
      "packages/core/workspace-kernel/src/projection/planning.test.ts",
      "packages/core/workspace-kernel/src/workspace-state/workspace/uncertainty-never-proves-absence.spec.ts",
    ],
  }),
  makeEntry("mcp-server:inline", {
    owner: "manual-preservation",
    evidence: [
      "packages/core/workspace-kernel/src/projection/mcps/native-mcp-availability.spec.ts",
    ],
  }),
  makeEntry("hook:projections", {
    owner: "sync",
    evidence: [
      "packages/core/workspace-features/src/sync/realizes-desired-state.spec.ts",
      "packages/core/workspace-features/src/sync/projection-currency-follows-state-authority.spec.ts",
    ],
  }),
  makeEntry("instruction:reconcile", {
    owner: "sync",
    evidence: [
      "packages/core/workspace-features/src/sync/reports-aggregate-projection-drift-at-unit-precision.spec.ts",
      "apps/cli/src/root/sync/handler.test.ts",
    ],
  }),
];

const packUninstallEntries: ReadonlyArray<RecoveryConformanceEntry> =
  packUninstallRecoveryIdentifiers.map((id) =>
    makeEntry(id, {
      owner: "direct-correction",
      // The blocker and its recovery now live with the uninstall use case:
      // that specification blocks on an incomplete graph, retires the
      // unreadable pack when every other pack is intact, and reaches the same
      // decision in preview and apply.
      evidence: [
        "packages/core/workspace-features/src/lifecycle/uninstall/retires-a-desired-pack-whose-package-is-unreadable.spec.ts",
      ],
    }),
  );

const recoveryRegistry: ReadonlyArray<RecoveryConformanceEntry> = [
  ...packageLintEntries,
  ...workspaceLintEntries,
  ...syncEntries,
  ...packUninstallEntries,
];

const adversarialContracts = [
  [
    "handled-failure-leaves-no-partial-closure",
    "packages/core/workspace-kernel/src/planning/plan/mutations-are-closure-atomic.spec.ts",
  ],
  [
    "unrelated-invalid-closure-allows-progress",
    "packages/core/workspace-features/src/sync/realizes-desired-state.spec.ts",
  ],
  [
    "authored-and-unowned-content-preserved",
    "packages/core/workspace-features/src/sync/preserves-unowned-agent-content.spec.ts",
  ],
  [
    "aggregate-contributors-survive-lifecycle",
    "packages/core/extension-kinds/src/instructions/manager.graph-projection.test.ts",
  ],
  [
    "sync-preserves-intent-and-satisfying-lock",
    "packages/core/workspace-features/src/sync/preserves-configuration-and-resolutions.spec.ts",
  ],
  [
    "lint-fix-does-no-lifecycle-work",
    "packages/core/workspace-features/src/linting/run/fix-repairs-only-determined-state.spec.ts",
  ],
  [
    "stale-and-concurrent-plans-do-not-interleave",
    "packages/core/workspace-kernel/src/projection/planning.test.ts",
  ],
  [
    "publication-interruption-converges",
    "packages/core/workspace-kernel/src/acquisition/canonical-directory.test.ts",
  ],
  // A formatter rewriting a generated body leaves its inputs unchanged, so
  // that specification reports nothing to reconcile and keeps the rewrite.
  [
    "formatter-drift-remains-projectable",
    "packages/core/workspace-features/src/sync/projection-currency-follows-state-authority.spec.ts",
  ],
  // A Registry that rebinds an accepted extension to a different publisher is
  // the divergent external replacement; the acceptance path both install and
  // update take reports it as an interactive-only risk before writing.
  [
    "divergent-external-replacement-is-disclosed",
    "packages/core/workspace-features/src/lifecycle/install/preview-is-pure.spec.ts",
  ],
  // A whole-workspace sync there reports each closure's own state: the
  // conflicting Pack closures blocked and the independent connection committed.
  [
    "global-sync-reports-local-outcomes",
    "packages/core/workspace-features/src/sync/reaccepts-desired-state-without-a-lockfile.spec.ts",
  ],
  [
    "lock-only-pack-members-do-not-create-reachability",
    "packages/core/workspace-features/src/lifecycle/uninstall/lock-state-never-creates-reachability.spec.ts",
  ],
  [
    "invalid-lock-authority-is-not-reconstructed",
    "packages/core/workspace-kernel/src/reconciliation/invalid-workspace-state-gates-operations.spec.ts",
  ],
  [
    "newer-lockfile-gate-names-upgrade",
    "packages/core/workspace-kernel/src/reconciliation/invalid-workspace-state-gates-operations.spec.ts",
  ],
  // A local source is mutable: that specification installs one, changes its
  // content, restores it, and shows the recorded identity return to its
  // original value rather than drifting.
  [
    "mutable-source-identity-is-stable",
    "packages/core/workspace-features/src/lifecycle/install/records-accepted-resolution.spec.ts",
  ],
  [
    "unsupported-state-is-rejected",
    "packages/core/workspace-kernel/src/workspace-state/desired/settings/schema.test.ts",
  ],
  [
    "pack-uninstall-readiness-agrees-with-apply",
    "packages/core/workspace-features/src/lifecycle/uninstall/retires-a-desired-pack-whose-package-is-unreadable.spec.ts",
  ],
] as const;

const missingRecoveryIds = (
  lintErrorIds: ReadonlyArray<string>,
  syncIds: ReadonlyArray<string>,
  uninstallIds: ReadonlyArray<string>,
  registry: ReadonlyArray<RecoveryConformanceEntry>,
): ReadonlyArray<string> => {
  const registered = new Set(registry.map(({ id }) => id));
  return [...lintErrorIds, INCOMPLETE_DESIRED_STATE_BLOCKER_ID, ...syncIds, ...uninstallIds].filter(
    (id) => !registered.has(id),
  );
};

const repositoryRoot = nodePath.resolve(
  nodePath.dirname(fileURLToPath(import.meta.url)),
  "../../../../..",
);

describe("recovery-conformance registry", () => {
  it("registers every shipped lint error and operation blocker exactly once", () => {
    expect(
      missingRecoveryIds(
        allCatalogErrorRuleIds,
        syncRecoveryIdentifiers,
        packUninstallRecoveryIdentifiers,
        recoveryRegistry,
      ),
    ).toEqual([]);
    const ids = recoveryRegistry.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const shipped = new Set([
      ...allCatalogErrorRuleIds,
      INCOMPLETE_DESIRED_STATE_BLOCKER_ID,
      ...syncRecoveryIdentifiers,
      ...packUninstallRecoveryIdentifiers,
    ]);
    expect(ids.filter((id) => !shipped.has(id))).toEqual([]);
  });

  it("binds every recovery contract to executable behavior evidence", () => {
    for (const entry of recoveryRegistry) {
      expect(entry.evidence.length, entry.id).toBeGreaterThan(0);
      for (const relativePath of entry.evidence) {
        expect(nodeFs.existsSync(nodePath.join(repositoryRoot, relativePath)), relativePath).toBe(
          true,
        );
      }
    }
  });

  it("binds every aggregate projection to multi-route executable coverage", () => {
    const coverage = aggregateCoverage;
    for (const unit of aggregateOwnershipUnits) {
      const paths = coverage[unit.unitId];
      expect(paths, unit.unitId).toBeDefined();
      for (const relativePath of paths ?? []) {
        const absolutePath = nodePath.join(repositoryRoot, relativePath);
        expect(nodeFs.existsSync(absolutePath), relativePath).toBe(true);
        const source = nodeFs.readFileSync(absolutePath, "utf8");
        expect(source.includes("pack-a") && source.includes("pack-b"), relativePath).toBe(true);
      }
    }
    const declared: ReadonlySet<string> = new Set(
      aggregateOwnershipUnits.map(({ unitId }) => unitId),
    );
    for (const unitId of Object.keys(coverage)) {
      expect(declared.has(unitId), unitId).toBe(true);
    }
  });

  it("registers every cross-cutting adversarial property with executable evidence", () => {
    const ids = adversarialContracts.map(([id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [id, relativePath] of adversarialContracts) {
      expect(id.length).toBeGreaterThan(0);
      expect(nodeFs.existsSync(nodePath.join(repositoryRoot, relativePath)), relativePath).toBe(
        true,
      );
    }
  });
});
