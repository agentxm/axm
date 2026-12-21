---
type: requirement-spec
id: cli_hooks_configure_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/hooks/preview-is-pure.test.ts
---

# Hook extension configuration preview validates values without writing or executing code

## Statement

When Hook extension configuration is previewed, AXM shall validate the proposed consumer values and report the planned configuration without changing settings, accepted resolutions, package content, native configuration, or verification receipts and without executing package code; invalid values shall be refused without mutation.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/hooks/configure/preview-is-pure`.

- [`cli/hooks/configure/preserves-acquisition-and-package-content`](preserves-acquisition-and-package-content.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

Byte snapshots and a script sentinel observe filesystem mutation and implicit package execution.
