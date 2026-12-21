---
type: requirement-spec
id: cli_install_non-installable-sources-do-not-mutate
verification:
  - name: "Platform checks in non-installable-sources-do-not-mutate.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/non-installable-sources-do-not-mutate.test.ts
---

# Install rejects a source it cannot install without changing the workspace

## Statement

An install from a bare name, an unknown extension type or a missing or empty local path shall fail without changing the workspace, identify an unmatched local path and give guidance distinguishing absence from a lack of matching extensions.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/non-installable-sources-do-not-mutate`.

## Evidence

Platform checks using property, example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Open questions

Whether an unknown extension type in a registry name fails as usage guidance or as not found is undecided; the scenario accepts either outcome.
