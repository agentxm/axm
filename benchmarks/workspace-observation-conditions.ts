/** Exact decision-table witnesses, reviewed against the conditional public allocation. */
import type { NamedCase } from "./workspace-observation-direct.js";
export const conditionExamples: Readonly<Record<string, ReadonlyArray<NamedCase>>> = {
  "A canonical full identity for an existing package that this workspace may author.": [
    {
      source:
        "packages/core/workspace-features/src/authoring/adopt/moves-package-into-workspace-authorship.spec.ts",
      name: "adopts an undeclared skill without losing package content",
    },
    {
      source:
        "packages/core/workspace-features/src/authoring/adopt/moves-package-into-workspace-authorship.spec.ts",
      name: "refuses to overwrite an existing authored destination",
    },
  ],
  "One or more explicit known IDs are supplied.": [
    {
      source: "apps/cli/src/root/agents/records-membership-and-realizes-outputs.spec.ts",
      name: "adding an agent records it as a durable target and realizes installed extensions for it",
    },
  ],
  "A request encounters a confirmable warning override, including explicitly selecting a retired agent.":
    [
      {
        source:
          "packages/core/workspace-features/src/configuration/membership/add-preview-is-pure.spec.ts",
        name: "a previewed add of a retired agent without its named policy reports the required override and changes nothing",
      },
    ],
  "Only this one selection flag is active.": [
    {
      source:
        "packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.spec.ts",
      name: "reports detected agents from real workspace state",
    },
    {
      source:
        "packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.spec.ts",
      name: "reports available agents from real workspace state",
    },
  ],
  "Both flags are active.": [
    {
      source:
        "packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.spec.ts",
      name: "keeps workstation evidence independent of generated project directories",
    },
  ],
  "Selected IDs are currently configured.": [
    {
      source:
        "packages/core/workspace-features/src/configuration/membership/remove-preview-is-pure.spec.ts",
      name: "a previewed remove of a configured agent changes no protected state",
    },
  ],
  "The named configured package is workspace sourced.": [
    {
      source:
        "packages/core/workspace-features/src/lifecycle/demote/replaces-workspace-source-with-selected-source.spec.ts",
      name: "preserves skill enabled=true while replacing the workspace source",
    },
    {
      source:
        "packages/core/workspace-features/src/lifecycle/demote/replaces-workspace-source-with-selected-source.spec.ts",
      name: "selects the replacement within the Pack's range",
    },
  ],
  "Replacement must be external, rather than a workspace locator.": [
    {
      source:
        "packages/core/workspace-features/src/lifecycle/demote/replaces-workspace-source-with-selected-source.spec.ts",
      name: "preserves skill enabled=true while replacing the workspace source",
    },
    {
      source:
        "packages/core/workspace-features/src/lifecycle/demote/replaces-workspace-source-with-selected-source.spec.ts",
      name: "refuses a replacement range the Pack's range excludes",
    },
  ],
  "Approval applies only to the explicit demotion condition.": [
    {
      source: "packages/core/workspace-features/src/lifecycle/demote/preview-is-pure.spec.ts",
      name: "a previewed demotion changes nothing and names the replacement it would apply",
    },
  ],
  "The route invokes shared resolveSource or a configured resolver for this source form.": [
    {
      source: "packages/core/workspace-kernel/src/sources/locator-grammar-is-stable.spec.ts",
      name: "rejects protocols outside the clone-URL contract",
    },
    {
      source: "packages/core/workspace-kernel/src/sources/locator-grammar-is-stable.spec.ts",
      name: "every sampled bare owner/repository pair expands deterministically",
    },
  ],
  "Command-path help only.": [
    {
      source: "apps/cli/src/command-help-is-complete.spec.ts",
      name: "every registered command describes its invocation and purpose",
    },
  ],
  "No help target is supplied.": [
    {
      source: "apps/cli-e2e/src/help/lists-available-topics.spec.ts",
      name: "lists the published topic inventory and supplies a working invocation",
    },
  ],
  "A help topic or command target is supplied.": [
    {
      source: "apps/cli-e2e/src/help/returns-requested-topic-or-command.spec.ts",
      name: "returns the same nested command help as the command's help flag",
    },
    {
      source: "apps/cli-e2e/src/help/returns-requested-topic-or-command.spec.ts",
      name: "offers executable topic discovery for an unknown target",
    },
  ],
  "A schema help topic is requested.": [
    {
      source: "apps/cli-e2e/src/help/schema-topics-return-json.spec.ts",
      name: "returns published schemas with machine=false",
    },
    {
      source: "apps/cli-e2e/src/help/schema-topics-return-json.spec.ts",
      name: "returns published schemas with machine=true",
    },
  ],
  "A supplied source is interpreted as a supported locator.": [
    {
      source: "packages/core/workspace-kernel/src/sources/locator-grammar-is-stable.spec.ts",
      name: "rejects traversing repository subpaths",
    },
    {
      source: "packages/core/workspace-kernel/src/sources/locator-grammar-is-stable.spec.ts",
      name: "every sampled bare owner/repository pair expands deterministically",
    },
  ],
  "A source is supplied to create direct intent.": [
    {
      source:
        "packages/core/workspace-features/src/lifecycle/install/records-direct-intent.spec.ts",
      name: "records the extension as directly desired workspace configuration",
    },
  ],
  "A source is supplied and selection is explicit or interactive.": [
    {
      source:
        "packages/core/workspace-features/src/lifecycle/install/install-forms-express-same-intent.spec.ts",
      name: "both forms report applied and produce the same configuration and realized content",
    },
    {
      source:
        "packages/core/workspace-features/src/lifecycle/install/install-forms-express-same-intent.spec.ts",
      name: "repeating the install through either form reports the same no-op and state",
    },
  ],
  "Explicitly recording one complete region of the planned instruction file as current.": [
    {
      source:
        "packages/core/workspace-features/src/configuration/instructions/records-current-projection.spec.ts",
      name: "records knowledge from its own accepted contributors without writing the file",
    },
    {
      source:
        "packages/core/workspace-features/src/configuration/instructions/records-current-projection.spec.ts",
      name: "rejects a region changed after planning and preserves the external edit",
    },
  ],
  "--depth omitted": [
    {
      source: "apps/cli-e2e/src/knowledge.e2e.test.ts",
      name: "discovers versioned concepts through query, pagination, resolution, retrieval, and graph navigation",
    },
  ],
  "--path is supplied; the selected package is authored content.": [
    {
      source:
        "packages/core/workspace-features/src/knowledge-query/lint/reports-validation-without-mutation.spec.ts",
      name: "reports and clears authored validation errors",
    },
  ],
  "--path is omitted; installed Knowledge is selected.": [
    {
      source:
        "packages/core/workspace-features/src/knowledge-query/lint/reports-validation-without-mutation.spec.ts",
      name: "validates every installed bundle by default and limits a named request",
    },
  ],
  "--path absent": [
    {
      source:
        "packages/core/workspace-features/src/knowledge-query/lint/reports-validation-without-mutation.spec.ts",
      name: "validates every installed bundle by default and limits a named request",
    },
  ],
  "Relative-path anchoring applies to a relative path. Selected-view purity applies without --fix; Git-index path selection concerns the selected project repository.":
    [
      {
        source: "apps/cli-e2e/src/relative-paths-start-in-selected-directory.spec.ts",
        name: "uses the selected workspace for a relative lint path and a configured local source",
      },
    ],
  "The selected-view purity association applies without --fix.": [
    {
      source:
        "packages/core/workspace-features/src/linting/run/observes-selected-filesystem-view.spec.ts",
      name: "distinguishes the exact Git index from the working tree without changing it",
    },
  ],
  "Selected-view purity applies without --fix; Git-index admission applies when --staged is selected.":
    [
      {
        source:
          "packages/core/workspace-features/src/linting/run/observes-selected-filesystem-view.spec.ts",
        name: "distinguishes the exact Git index from the working tree without changing it",
      },
      {
        source:
          "packages/core/workspace-features/src/linting/run/git-index-requires-a-resolved-index.spec.ts",
        name: "explains that merge entries must be resolved while preserving every stage and working file",
      },
    ],
  "--staged is selected, including the refusal of user scope.": [
    {
      source:
        "packages/core/workspace-features/src/linting/run/git-index-requires-a-resolved-index.spec.ts",
      name: "refuses user scope for an otherwise resolved Git index without changing anything",
    },
  ],
  "--outdated is true and both lifecycle flags are false.": [
    {
      source:
        "packages/core/workspace-features/src/inspection/extension-list/assesses-updates-through-recorded-registry.spec.ts",
      name: "assesses a disabled installation after its Registry publishes a newer matching version",
    },
    {
      source:
        "packages/core/workspace-features/src/inspection/extension-list/reports-incomplete-assessment.spec.ts",
      name: "retains a failed assessment beside an independently confirmed update",
    },
  ],
  "Either lifecycle flag selects its metadata; together they select the union. All assessment flags absent select ordinary inventory.":
    [
      {
        source:
          "packages/core/workspace-features/src/inspection/extension-list/filters-registry-lifecycle.spec.ts",
        name: "independent listing decisions reuse one Registry response and the next query sees withdrawal",
      },
    ],
  "--outdated is combined with either lifecycle flag.": [
    {
      source: "apps/cli/src/root/list/rejects-incompatible-filters.spec.ts",
      name: 'does not perform remote assessment for conflicting filters: {"deprecated":true,"archived":false}',
    },
    {
      source: "apps/cli/src/root/list/rejects-incompatible-filters.spec.ts",
      name: 'does not perform remote assessment for conflicting filters: {"deprecated":false,"archived":true}',
    },
  ],
  "Pack/members are installed state in the selected project or user workspace.": [
    {
      source:
        "packages/core/workspace-features/src/lifecycle/unpack/unpack-promotes-members-without-overwriting-direct-intent.spec.ts",
      name: "promotes a member that only carried a configuration entry",
    },
    {
      source:
        "packages/core/workspace-features/src/lifecycle/unpack/unpack-promotes-members-without-overwriting-direct-intent.spec.ts",
      name: "preserves members with existing direct declarations=true",
    },
  ],
  "In project scope, selects the instruction source or turns instruction management off.": [
    {
      source:
        "packages/core/workspace-features/src/configuration/setup/bootstrap-workspace.test.ts",
      name: "setup decisions and reporting share selected documents and directories until the next operation",
    },
  ],
  "An exact extension@version is supplied; ranges, wildcards and omitted versions are excluded.": [
    {
      source:
        "packages/core/workspace-features/src/publishing/yank/unyank-requires-an-exact-version.spec.ts",
      name: "sends a single version-specific deletion and reports that version",
    },
  ],
  "Omitted and exact-version forms have separate selection authorities.": [
    {
      source:
        "packages/supporting/cli-maintenance/src/self-update/adapters/releases/latest-uses-production-distribution.spec.ts",
      name: "selects the validated coordinate in exactly one distribution request",
    },
    {
      source:
        "packages/supporting/cli-maintenance/src/self-update/adapters/releases/exact-version-bypasses-discovery.spec.ts",
      name: "derives the immutable coordinate without latest-release discovery",
    },
  ],
};
