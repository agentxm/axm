---
type: requirement-spec
id: cli_update_selects-configured-sources
verification:
  - name: "Acceptance platform checks in selector.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/selector.test.ts
  - name: "Additional process checks in update-source-selection.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/update-source-selection.e2e.test.ts
---

# Update selects configured declarations within a bound identity

## Statement

A typed update shall intersect its exact source selector with the union of distinct local names and globs, selecting only enabled direct declarations with a package source before expanding shared ownership and dependencies. It shall bind a selector once per invocation. Registry identity includes the effective endpoint and fully qualified name. A root update shall reject a local MCP connection label with guidance to preview the typed update, follow the bound endpoint for a Registry identity and refuse to substitute another Registry or replace a non-Registry source. A Git selector shall match only the same repository and every specified package path and ref, with each omitted component unconstrained. Invalid or unbound selectors shall fail distinctly from a valid empty selection. Neither preview nor execution shall acquire or change unrelated packages.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/selects-configured-sources`.

- [`source-resolution/locator-grammar-is-stable`](../../source-resolution/locator-grammar-is-stable.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

Production source resolution and the desired graph consume the settings of a temporary workspace, with a counted Registry binding.

Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.
