---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/publication-gate-is-fixed.requirement.spec.md#the-publication-gate-is-fixed-and-ignores-locally-relaxed-lint-rules"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The publication gate is fixed and ignores locally relaxed lint rules

## Statement

When a selected workspace-authored extension violates the fixed publication gate, publish shall block it in preview and apply alike, shall identify the violated publication condition, and shall upload nothing, regardless of any lint rule relaxed in axm.json.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/publication-gate-is-fixed`.

- Supersedes `cli/publish/preview-is-pure-and-gate-is-fixed`.

## Evidence

Platform checks using decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in publication-gate-is-fixed.test.ts](<../../packages/core/workspace-features/src/publishing/lint-gate/publication-gate-is-fixed.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/publication-gate-is-fixed.requirement.spec.md#the-publication-gate-is-fixed-and-ignores-locally-relaxed-lint-rules>)
