---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/publication-controls-remain-private.requirement.spec.md#publication-consumes-selection-controls-without-distributing-them"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication consumes selection controls without distributing them

## Statement

Every publication route shall require a regular-file distribution manifest, omit publish.include and publish.exclude from it, remove an emptied publish object, preserve other metadata and source files, omit every .gitignore entry including case variants despite explicit inclusion with local omission diagnostics, and keep selection rules out of Registry request metadata while reporting sizes and integrity of the resulting archive.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Arbitrary content references and public source repositories are outside this selection-control boundary.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/publication-controls-remain-private`.

## Evidence

Platform checks using example, decision-table (per-change).

Actual filesystem sources and uploaded ZIP bytes establish the distribution boundary; recorded HTTP requests establish outgoing metadata but do not prove remote Registry storage behavior.

## Verification

- [Platform checks in publication-controls-remain-private.test.ts](<../../packages/core/workspace-features/src/publishing/archive/publication-controls-remain-private.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/publication-controls-remain-private.requirement.spec.md#publication-consumes-selection-controls-without-distributing-them>)
