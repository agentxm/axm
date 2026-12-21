---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/non-installable-sources-do-not-mutate.requirement.spec.md#install-rejects-a-source-it-cannot-install-without-changing-the-workspace"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Install rejects a source it cannot install without changing the workspace

## Statement

An install from a bare name, an unknown extension type or a missing or empty local path shall fail without changing the workspace, identify an unmatched local path and give guidance distinguishing absence from a lack of matching extensions.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/non-installable-sources-do-not-mutate`.

## Evidence

Platform checks using property, example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Open questions

Whether an unknown extension type in a registry name fails as usage guidance or as not found is undecided; the scenario accepts either outcome.

## Verification

- [Platform checks in non-installable-sources-do-not-mutate.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/non-installable-sources-do-not-mutate.test.ts>)

---

[View source](<../../specs/requirements/cli/install/non-installable-sources-do-not-mutate.requirement.spec.md#install-rejects-a-source-it-cannot-install-without-changing-the-workspace>)
