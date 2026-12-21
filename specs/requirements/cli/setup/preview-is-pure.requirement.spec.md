---
type: requirement-spec
id: cli_setup_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/setup/preview-is-pure.test.ts
---

# Initialization preview describes the workspace it would create without creating it

## Statement

When axm init runs in preview mode, it shall report the workspace it would initialize with a previewed outcome and shall not create settings, the lockfile, the runtime directory, instruction files, or any agent output, whether or not preapproval accompanies the preview.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/setup/preview-is-pure`.

- [`cli/setup/preview-resolves-inputs-without-prompts`](preview-resolves-inputs-without-prompts.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
