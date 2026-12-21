---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/instructions/enable/preview-is-pure.requirement.spec.md#instruction-management-enable-preview-describes-the-aliases-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Instruction management enable preview describes the aliases without changing any state

## Statement

When instructions enable runs in preview mode for a workspace whose instruction files are unmanaged, it shall report the recorded choice and alias files it would create with a previewed outcome and shall not change settings, alias files, ignore regions, or any other workspace state.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/instructions/enable/preview-is-pure`.

- [`cli/instructions/enable/records-choice-and-reconciles-aliases`](<cli-instructions-enable-records-choice-and-reconciles-aliases.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

The installed parser selects an authored file and gitignore policy, and the disk witness compares the requested source, aliases, settings and ignore region before and after preview and apply.

## Verification

- [Acceptance platform checks in enable-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/configuration/instructions/enable-preview-is-pure.test.ts>)
- [Additional process checks in instructions-file-options.e2e.test.ts](<../../apps/cli-e2e/src/instructions-file-options.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/instructions/enable/preview-is-pure.requirement.spec.md#instruction-management-enable-preview-describes-the-aliases-without-changing-any-state>)
