---
type: requirement-spec
id: settings-contract_withdraws-new-settings-entries-exactly
verification:
  - name: "Acceptance platform checks in withdraws-new-settings-entries-exactly.test.ts"
    source: ../../../packages/core/workspace-kernel/src/workspace-state/desired/settings/withdraws-new-settings-entries-exactly.test.ts
  - name: "Additional process checks in native-round-trip.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/native-round-trip.e2e.test.ts
---

# Withdrawing newly introduced settings intent restores its exact baseline

## Statement

When precisely a newly introduced settings declaration is withdrawn without intervening intent or file-identity changes, AXM shall restore the prior bytes and preserve preexisting empty maps. Explicit adoption and activation shall not establish this restoration authority; stale or missing proof shall never remove unrelated content.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../axm.system.spec.md#safe-repetition)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/withdraws-new-settings-entries-exactly`.

- [`settings-contract/saving-settings-preserves-authored-formatting`](saving-settings-preserves-authored-formatting.requirement.spec.md)

## Evidence

Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.

Platform checks using example, decision-table (per-change).

Atomic file publication and independent receipt reads expose original bytes and container identities.
