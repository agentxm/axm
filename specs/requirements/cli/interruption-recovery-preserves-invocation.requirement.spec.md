---
type: requirement-spec
id: cli_interruption-recovery-preserves-invocation
verification:
  - name: "Memory checks in interruption-recovery-preserves-invocation.test.ts"
    source: ../../../apps/cli/src/interruption-recovery-preserves-invocation.test.ts
---

# Interruption recovery preserves the classified invocation

## Statement

AXM shall offer the original command after an interruption during acquisition for an apply, advise checking the workspace before retrying when settlement is unknown, preserve the classified invocation's arguments and scope in every interruption recovery, and omit the command whenever any argument cannot be safely rendered.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/interruption-recovery-preserves-invocation`.

## Evidence

Memory checks using example (per-change).

The production lifecycle and plan-invocation helpers run under interruption with a recorded journal and screen; the journal models already-started work, not actual extension installation.
