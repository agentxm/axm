---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/lockfile/withdraws-new-resolutions-exactly.requirement.spec.md#withdrawing-a-newly-reachable-resolution-restores-its-original-lockfile-bytes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Withdrawing a newly reachable resolution restores its original lockfile bytes

## Statement

When one newly reachable extension's accepted resolution is precisely withdrawn without intervening lockfile or identity changes, AXM shall restore the prior lockfile bytes. Repairing an already reachable identity shall not establish this cleanup authority; unavailable or stale evidence shall preserve unowned content.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/lockfile/withdraws-new-resolutions-exactly`.

## Evidence

Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.

Platform checks using example, decision-table (per-change).

Separate file publications and receipt reads expose exact lockfile bytes and physical identity.

## Verification

- [Acceptance platform checks in withdraws-new-resolutions-exactly.test.ts](<../../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/withdraws-new-resolutions-exactly.test.ts>)
- [Additional process checks in native-round-trip.e2e.test.ts](<../../apps/cli-e2e/src/native-round-trip.e2e.test.ts>)

---

[View source](<../../specs/requirements/workspace/lockfile/withdraws-new-resolutions-exactly.requirement.spec.md#withdrawing-a-newly-reachable-resolution-restores-its-original-lockfile-bytes>)
