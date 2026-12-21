---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/preview-is-pure.requirement.spec.md#initialization-preview-describes-the-workspace-it-would-create-without-creating-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Initialization preview describes the workspace it would create without creating it

## Statement

When axm init runs in preview mode, it shall report the workspace it would initialize with a previewed outcome and shall not create settings, the lockfile, the runtime directory, instruction files, or any agent output, whether or not preapproval accompanies the preview.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/setup/preview-is-pure`.

- [`cli/setup/preview-resolves-inputs-without-prompts`](<cli-setup-preview-resolves-inputs-without-prompts.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/setup/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/preview-is-pure.requirement.spec.md#initialization-preview-describes-the-workspace-it-would-create-without-creating-it>)
