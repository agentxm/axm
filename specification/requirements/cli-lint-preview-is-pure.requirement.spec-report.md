---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/preview-is-pure.requirement.spec.md#lint-fix-preview-describes-offline-normalization-without-applying-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint fix preview describes offline normalization without applying it

## Statement

When lint runs with --fix --preview, it shall report eligible instruction-alias normalization without changing workspace state or accessing a registry, and applying the same local state shall normalize those aliases without performing general workspace reconciliation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/lint/preview-is-pure`.

- [`cli/lint/fix-repairs-only-determined-state`](<cli-lint-fix-repairs-only-determined-state.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/linting/run/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/preview-is-pure.requirement.spec.md#lint-fix-preview-describes-offline-normalization-without-applying-it>)
