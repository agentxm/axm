---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/interruption-recovery-preserves-invocation.requirement.spec.md#interruption-recovery-preserves-the-classified-invocation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Interruption recovery preserves the classified invocation

## Statement

AXM shall offer the original command after an interruption during acquisition for an apply, advise checking the workspace before retrying when settlement is unknown, preserve the classified invocation's arguments and scope in every interruption recovery, and omit the command whenever any argument cannot be safely rendered.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/interruption-recovery-preserves-invocation`.

## Evidence

Memory checks using example (per-change).

The production lifecycle and plan-invocation helpers run under interruption with a recorded journal and screen; the journal models already-started work, not actual extension installation.

## Verification

- [Memory checks in interruption-recovery-preserves-invocation.test.ts](<../../apps/cli/src/interruption-recovery-preserves-invocation.test.ts>)

---

[View source](<../../specs/requirements/cli/interruption-recovery-preserves-invocation.requirement.spec.md#interruption-recovery-preserves-the-classified-invocation>)
