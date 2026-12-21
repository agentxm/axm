---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publication-selects-matching-authored-extensions.requirement.spec.md#publication-selectors-and-filters-narrow-the-workspace-authored-set"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication selectors and filters narrow the workspace-authored set

## Statement

Root publish shall select matching workspace-authored extensions using fully qualified or type-qualified selectors and globs or argument-free owner, type and exclusion filters, while type-specific publication shall interpret its names, globs, fully qualified selectors and filters only within that type, each defaulting to all authored candidates in its scope.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/publication-selects-matching-authored-extensions`.

- [`apps/cli/help/topics/publish.md`](<../../apps/cli/help/topics/publish.md>)

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

- [`apps/cli/src/root/publish/per-type-command.ts`](<../../apps/cli/src/root/publish/per-type-command.ts>)
- Supersedes `cli/publish/selectors-and-filters-narrow-authored-candidates`.

## Evidence

Platform checks using decision-table, example (per-change).

Selection is decided by the publish use case over the workspace's authored records; running it against a real file Registry shows exactly which archives the selection distributed.

The examples use file Registry destinations and a bounded selector/filter decision table. They do not establish every glob shape, repeated-filter combination, or remote Registry interaction. To close this gap, retain the type-bound selection evidence while adding any newly accepted selector grammar and interaction cases under their exact applicability.

## Open questions

For an explicit selector with no match, including a fully qualified name of another type at a type-specific command, which diagnostic and result status are required? The selection must not broaden, but this owner does not fix the no-match reporting policy.

## Verification

- [Platform checks in publication-selects-matching-authored-extensions.test.ts](<../../packages/core/workspace-features/src/publishing/selection/publication-selects-matching-authored-extensions.test.ts>)

---

[View source](<../../specs/requirements/cli/publication-selects-matching-authored-extensions.requirement.spec.md#publication-selectors-and-filters-narrow-the-workspace-authored-set>)
