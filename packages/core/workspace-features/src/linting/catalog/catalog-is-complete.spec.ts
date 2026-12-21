import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";

import { defineSpecification } from "@agentxm/specification-metadata";

import { allCatalogRuleMetadata } from "./index.js";

export const specification = defineSpecification({
  requirement: "cli/lint/catalog-is-complete",
  title: "Every supported lint rule has a stable default and input scope",
  statement:
    "The lint rule catalog shall expose exactly the accepted rule identities, and each rule shall declare its accepted default severity and the filesystem views (filesystem, git-index) it observes.",
  class: "functional",
  role: "interface",
  goals: ["machine-automation", "workspace-intent-fidelity"],
  boundary: "memory",
  boundaryRationale:
    "Rule identity, default severity, and input scope are properties of the composed catalog itself; reading them needs nothing but the catalog.",
  methods: ["contract", "decision-table"],
  derivedFrom: [
    "packages/core/workspace-features/src/linting/catalog/catalog-metadata.test.ts",
    "packages/core/workspace-kernel/src/workspace-state/desired/settings/generated-schema.test.ts",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

// The generated settings schema is held to this same inventory by ordinary
// tests rather than by this specification: `catalog-metadata.test.ts` pins the
// executable workspace rules to the static workspace contract, and
// `generated-schema.test.ts` pins the published `lint.rules` properties to
// that contract. Generation freshness is mechanism, not a decided rule.

type ExpectedRule = readonly [
  id: string,
  defaultSeverity: "error" | "warning" | "info",
  views: ReadonlyArray<"filesystem" | "git-index">,
];

const bothViews = ["filesystem", "git-index"] as const;
const workspaceView = ["filesystem"] as const;

/**
 * Accepted lint-rule inventory. This is intentionally independent of the
 * implementation catalog: changing a rule id, default, or input scope is a
 * product-contract change that must update this specification deliberately.
 * Rule grouping and reporting order are not contract facts and are verified
 * internally.
 */
const expectedRules: ReadonlyArray<ExpectedRule> = [
  ["skill/skill-md-present", "error", bothViews],
  ["skill/manifest-present", "error", bothViews],
  ["skill/frontmatter-parseable", "error", bothViews],
  ["skill/frontmatter-standard-valid", "error", bothViews],
  ["skill/manifest-schema-valid", "error", bothViews],
  ["skill/manifest-keys-recognized", "error", bothViews],
  ["skill/standalone-declaration-valid", "warning", bothViews],
  ["skill/recommended-packs-valid", "warning", bothViews],
  ["skill/named-extensions-declared", "warning", bothViews],
  ["pack/manifest-present", "error", bothViews],
  ["pack/manifest-schema-valid", "error", bothViews],
  ["pack/manifest-keys-recognized", "error", bothViews],
  ["subagent/manifest-present", "error", bothViews],
  ["subagent/manifest-schema-valid", "error", bothViews],
  ["subagent/manifest-keys-recognized", "error", bothViews],
  ["subagent/standalone-declaration-valid", "warning", bothViews],
  ["subagent/recommended-packs-valid", "warning", bothViews],
  ["mcp-server/manifest-present", "error", bothViews],
  ["mcp-server/manifest-schema-valid", "error", bothViews],
  ["mcp-server/manifest-keys-recognized", "error", bothViews],
  ["mcp-server/standalone-declaration-valid", "warning", bothViews],
  ["mcp-server/recommended-packs-valid", "warning", bothViews],
  ["hook/manifest-present", "error", bothViews],
  ["hook/manifest-schema-valid", "error", bothViews],
  ["hook/manifest-keys-recognized", "error", bothViews],
  ["hook/native-bindings-supported", "error", bothViews],
  ["hook/referenced-files-exist", "error", bothViews],
  ["hook/standalone-declaration-valid", "warning", bothViews],
  ["hook/recommended-packs-valid", "warning", bothViews],
  ["rule/manifest-present", "error", bothViews],
  ["rule/manifest-schema-valid", "error", bothViews],
  ["rule/manifest-keys-recognized", "error", bothViews],
  ["rule/standalone-declaration-valid", "warning", bothViews],
  ["rule/recommended-packs-valid", "warning", bothViews],
  ["knowledge/manifest-present", "error", bothViews],
  ["knowledge/manifest-schema-valid", "error", bothViews],
  ["knowledge/manifest-keys-recognized", "error", bothViews],
  ["knowledge/standalone-declaration-valid", "warning", bothViews],
  ["knowledge/recommended-packs-valid", "warning", bothViews],
  ["knowledge/bundle-too-large", "error", bothViews],
  ["knowledge/file-too-large", "error", bothViews],
  ["knowledge/invalid-tags", "error", bothViews],
  ["knowledge/missing-root-index", "error", bothViews],
  ["knowledge/missing-okf-version", "error", bothViews],
  ["knowledge/missing-title", "warning", bothViews],
  ["knowledge/missing-description", "warning", bothViews],
  ["knowledge/missing-manifest-description", "warning", bothViews],
  ["knowledge/empty-bundle", "warning", bothViews],
  ["knowledge/missing-tags", "warning", bothViews],
  ["knowledge/symbolic-link", "error", bothViews],
  ["knowledge/too-many-files", "error", bothViews],
  ["knowledge/unsupported-okf-version", "error", bothViews],
  ["knowledge/missing-type", "error", bothViews],
  ["knowledge/invalid-frontmatter", "error", bothViews],
  ["knowledge/case-collision", "error", bothViews],
  ["knowledge/dangerous-uri", "error", bothViews],
  ["knowledge/detected-secret", "error", bothViews],
  ["knowledge/unsafe-path", "error", bothViews],
  ["knowledge/invalid-index", "error", bothViews],
  ["knowledge/invalid-log", "error", bothViews],
  ["knowledge/invalid-resource", "error", bothViews],
  ["knowledge/escaping-resource", "error", bothViews],
  ["knowledge/unresolved-resource", "warning", bothViews],
  ["knowledge/broken-internal-link", "warning", bothViews],
  ["knowledge/escaping-link", "warning", bothViews],
  ["knowledge/unreachable-concept", "warning", bothViews],
  ["knowledge/missing-index-entry", "warning", bothViews],
  ["knowledge/stale-index-entry", "warning", bothViews],
  ["knowledge/embedded-html", "warning", bothViews],
  ["knowledge/duplicate-resource", "warning", bothViews],
  ["knowledge/inconsistent-type", "warning", bothViews],
  ["knowledge/large-concept", "warning", bothViews],
  ["knowledge/large-index", "warning", bothViews],
  ["knowledge/unreferenced-asset", "warning", bothViews],
  ["knowledge/invalid-sources", "error", bothViews],
  ["knowledge/invalid-generated", "error", bothViews],
  ["knowledge/invalid-verified", "error", bothViews],
  ["knowledge/invalid-status", "error", bothViews],
  ["knowledge/invalid-stale-after", "error", bothViews],
  ["knowledge/invalid-attestation", "error", bothViews],
  ["knowledge/missing-frontmatter", "error", bothViews],
  ["knowledge/superseded-timestamp", "error", bothViews],
  ["knowledge/superseded-citations", "error", bothViews],
  ["knowledge/missing-index-heading", "error", bothViews],
  ["knowledge/unexpected-log-frontmatter", "error", bothViews],
  ["knowledge/unordered-log-dates", "error", bothViews],
  ["workspace/initialized", "error", bothViews],
  ["workspace/settings-schema-valid", "error", bothViews],
  ["workspace/settings-keys-recognized", "error", bothViews],
  ["workspace/lockfile-valid", "error", bothViews],
  ["workspace/source-endpoints-aligned", "error", bothViews],
  ["workspace/desired-state-reconcilable", "error", bothViews],
  ["workspace/axm-skill-declared", "info", bothViews],
  ["workspace/axm-skill-compatible", "error", bothViews],
  ["workspace/agents-recognized", "error", bothViews],
  ["workspace/agents-detected-declared", "warning", workspaceView],
  ["workspace/agents-projections-stale", "warning", workspaceView],
  ["workspace/instructions-source-present", "error", bothViews],
  ["workspace/instructions-byte-limit", "warning", bothViews],
  ["workspace/instructions-target-current", "warning", workspaceView],
  ["workspace/instructions-target-unowned", "warning", workspaceView],
  ["workspace/instructions-target-stale", "warning", workspaceView],
  ["workspace/instructions-agent-supported", "warning", bothViews],
  ["workspace/instructions-gitignore-current", "info", bothViews],
  ["workspace/projection-ownership-valid", "error", workspaceView],
  ["workspace/projection-contributors-rendered", "warning", workspaceView],
  ["workspace/projection-modified", "info", workspaceView],
  ["workspace/unknown-axm-fence", "info", workspaceView],
  ["workspace/managed-file-unowned", "warning", workspaceView],
  ["workspace/installed-but-not-configured", "warning", workspaceView],
  ["workspace/authored-extension-declared", "warning", workspaceView],
  ["workspace/install-root-entries-recognized", "warning", workspaceView],
  ["workspace/project-outputs-not-shadowed", "warning", workspaceView],
  ["workspace/exposed-axm-skill-compatible", "warning", workspaceView],
  ["workspace/native-output-links-resolve", "warning", workspaceView],
  ["workspace/native-outputs-readable", "warning", workspaceView],
  ["workspace/user-outputs-have-settings", "warning", workspaceView],
  ["workspace/agent-content-has-settings", "warning", workspaceView],
  ["workspace/skills-declarations-valid", "error", bothViews],
  ["workspace/packs-declarations-valid", "error", bothViews],
  ["workspace/packs-shared-members-distributable", "error", bothViews],
  ["workspace/configured-but-not-installed", "error", bothViews],
  ["workspace/knowledge-state-valid", "error", bothViews],
  ["workspace/mcps-transport-exclusivity", "warning", bothViews],
  ["workspace/mcps-no-secret-literal", "warning", bothViews],
  ["workspace/mcps-agent-drift", "warning", workspaceView],
  ["workspace/skills-lockfile-aligned", "error", bothViews],
  ["workspace/skills-integrity-valid", "error", bothViews],
  ["workspace/skills-artifacts-correct", "error", workspaceView],
  ["workspace/packs-dependencies-resolved", "error", bothViews],
];

const sorted = (values: ReadonlyArray<string>): ReadonlyArray<string> => [...values].sort();
const acceptedRuleIds = sorted(expectedRules.map(([id]) => id));

describe("Lint rule catalog", () => {
  it.effect("the lint surface exposes exactly the accepted rule identities", () =>
    Effect.sync(() => {
      expect(sorted(allCatalogRuleMetadata.map((entry) => entry.id))).toEqual(acceptedRuleIds);
    }),
  );

  it.effect.each(expectedRules)("$0 has its accepted default severity and input scope", (row) =>
    Effect.sync(() => {
      const [id, defaultSeverity, views] = row;
      const rule = allCatalogRuleMetadata.find((entry) => entry.id === id);
      expect(rule?.defaultSeverity, `default severity of ${id}`).toBe(defaultSeverity);
      expect(sorted(rule?.views ?? []), `filesystem views of ${id}`).toEqual(sorted(views));
    }),
  );
});
