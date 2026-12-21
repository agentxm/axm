---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/settings-contract/withdraws-new-settings-entries-exactly.requirement.spec.md#withdrawing-newly-introduced-settings-intent-restores-its-exact-baseline"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Withdrawing newly introduced settings intent restores its exact baseline

## Statement

When precisely a newly introduced settings declaration is withdrawn without intervening intent or file-identity changes, AXM shall restore the prior bytes and preserve preexisting empty maps. Explicit adoption and activation shall not establish this restoration authority; stale or missing proof shall never remove unrelated content.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `settings-contract/withdraws-new-settings-entries-exactly`.

- [`settings-contract/saving-settings-preserves-authored-formatting`](<settings-contract-saving-settings-preserves-authored-formatting.requirement.spec-report.md>)

## Evidence

Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.

Platform checks using example, decision-table (per-change).

Atomic file publication and independent receipt reads expose original bytes and container identities.

## Verification

- [Acceptance platform checks in withdraws-new-settings-entries-exactly.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/settings/withdraws-new-settings-entries-exactly.test.ts>)
- [Additional process checks in native-round-trip.e2e.test.ts](<../../apps/cli-e2e/src/native-round-trip.e2e.test.ts>)

---

[View source](<../../specs/requirements/settings-contract/withdraws-new-settings-entries-exactly.requirement.spec.md#withdrawing-newly-introduced-settings-intent-restores-its-exact-baseline>)
