---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/hooks/configure/preview-is-pure.requirement.spec.md#hook-extension-configuration-preview-validates-values-without-writing-or-executing-code"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hook extension configuration preview validates values without writing or executing code

## Statement

When Hook extension configuration is previewed, AXM shall validate the proposed consumer values and report the planned configuration without changing settings, accepted resolutions, package content, native configuration, or verification receipts and without executing package code; invalid values shall be refused without mutation.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/hooks/configure/preview-is-pure`.

- [`cli/hooks/configure/preserves-acquisition-and-package-content`](<cli-hooks-configure-preserves-acquisition-and-package-content.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Byte snapshots and a script sentinel observe filesystem mutation and implicit package execution.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/hooks/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/hooks/configure/preview-is-pure.requirement.spec.md#hook-extension-configuration-preview-validates-values-without-writing-or-executing-code>)
