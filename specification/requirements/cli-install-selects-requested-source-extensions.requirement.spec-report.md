---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/selects-requested-source-extensions.requirement.spec.md#installation-selects-the-requested-extensions-from-what-a-source-offers"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installation selects the requested extensions from what a source offers

## Statement

For an installable source, a request that names one or more of its extensions shall install exactly the discovered extensions its names or patterns match, in source order, and shall fail as not found without installing anything when no name matches, with external skills also selectable by exact source-relative path, including distinct same-name candidates; a source shall offer the extensions it authors and not the packages it holds from other publishers, which shall remain installable by name; a request that selects all shall install, without opening a selection interaction, every offered Pack and every other offered extension that no Pack among them brings, across the types the request covers; a request that both names extensions and selects all, and an unattended request that does neither and lacks a unique exact embedded selection, shall fail as usage guidance; a request that leaves the choice open where a selection interaction is available shall ask once across every type the source offers; and an extension chosen both directly and through a Pack shall keep both routes as one unit. An exact package locator shall constrain name patterns to that package, without duplicate selections or expansion to another type. One policy decides this for every installable type.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Discovery decides which extensions a source offers and which packages it holds from other publishers, under extension-discovery/workspace-sources-offer-their-authored-roots; selection takes that standing as given.

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/selects-requested-source-extensions`.

- [`packages/core/workspace-features/src/lifecycle/install/selection.ts`](<../../packages/core/workspace-features/src/lifecycle/install/selection.ts>)

- [`packages/core/workspace-features/src/lifecycle/install/install-extensions.ts`](<../../packages/core/workspace-features/src/lifecycle/install/install-extensions.ts>)

- `apps/cli-e2e/src/cli-commands/skills/install/command.e2e.ts`
- Supersedes `cli/skills/install/selects-requested-source-skills`.

## Evidence

Platform checks using decision-table, example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.

The source populations include a file Registry and local native trees with unique and same-name skills, two uniquely named subagents, and one mixed local source holding a Pack, its member, a rule, and an acquired skill. These examples do not establish discovery or selection through remote Git or HTTP Registry providers, native ownership conflicts, invalid sibling packages, or an actual interactive terminal session, and the remaining installable types are covered by the shared policy's ordinary tests rather than by an example here. To close this gap, add distinct source-provider and interaction evidence when those selection conditions are allocated; keep unresolved selector policies explicit until decided.

## Open questions

Must a request containing both matched and unmatched names install its matches, as it does today, or fail as a whole?

## Verification

- [Acceptance platform checks in selects-requested-source-extensions.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/selects-requested-source-extensions.test.ts>)
- [Additional process checks in workspace-authoring-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/install/selects-requested-source-extensions.requirement.spec.md#installation-selects-the-requested-extensions-from-what-a-source-offers>)
