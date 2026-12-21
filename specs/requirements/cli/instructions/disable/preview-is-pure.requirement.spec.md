---
type: requirement-spec
id: cli_instructions_disable_preview-is-pure
verification:
  - name: "Platform checks in disable-preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/instructions/disable-preview-is-pure.test.ts
---

# Instruction management disable preview describes the removals without changing any state

## Statement

When instructions disable runs in preview mode for a workspace with managed instruction files, it shall report the recorded choice and owned aliases it would remove with a previewed outcome and shall not change settings, alias files, ignore regions, or any other workspace state.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/instructions/disable/preview-is-pure`.

- [`cli/instructions/disable/removes-only-owned-aliases`](removes-only-owned-aliases.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.

## Open questions

A preview whose request is already satisfied settles as a no-op here because the instructions use case detects 'already current' before planning, while install's satisfied preview reports 'previewed'. The plan-family decision at workspace-operations — whether every planner settles the satisfied case before planning — determines which outcome this example asserts; until then it records current behaviour.
