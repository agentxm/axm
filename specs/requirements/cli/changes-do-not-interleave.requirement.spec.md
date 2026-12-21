---
type: requirement-spec
id: cli_changes-do-not-interleave
verification:
  - name: "Process checks in changes-do-not-interleave.test.ts"
    source: ../../../packages/core/workspace-kernel/src/settlement/changes-do-not-interleave.test.ts
---

# Concurrent changes to one workspace never interleave

## Statement

When changes contend for the same workspace, AXM shall prevent one change from applying workspace writes while another is in progress and shall allow a change refused for contention to proceed when retried after the workspace becomes available.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/changes-do-not-interleave`.

## Evidence

Process checks using example (per-change).

Separate Node processes overlap while using the published transition and transaction boundaries of @agentxm/workspace-kernel/settlement and @agentxm/workspace-kernel/settlement/live, which is where a change's write window is opened and closed.
