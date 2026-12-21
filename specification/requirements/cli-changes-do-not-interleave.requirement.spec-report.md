---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/changes-do-not-interleave.requirement.spec.md#concurrent-changes-to-one-workspace-never-interleave"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Concurrent changes to one workspace never interleave

## Statement

When changes contend for the same workspace, AXM shall prevent one change from applying workspace writes while another is in progress and shall allow a change refused for contention to proceed when retried after the workspace becomes available.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/changes-do-not-interleave`.

## Evidence

Process checks using example (per-change).

Separate Node processes overlap while using the published transition and transaction boundaries of @agentxm/workspace-kernel/settlement and @agentxm/workspace-kernel/settlement/live, which is where a change's write window is opened and closed.

## Verification

- [Process checks in changes-do-not-interleave.test.ts](<../../packages/core/workspace-kernel/src/settlement/changes-do-not-interleave.test.ts>)

---

[View source](<../../specs/requirements/cli/changes-do-not-interleave.requirement.spec.md#concurrent-changes-to-one-workspace-never-interleave>)
