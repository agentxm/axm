---
type: requirement-spec
id: cli_recovery-commands-preserve-classified-arguments
verification:
  - name: "Memory checks in scoped-command.test.ts"
    source: ../../../apps/cli/src/root/shared/scoped-command.test.ts
---

# Recovery commands preserve classified arguments when applying workspace scope

## Statement

AXM shall preserve an explicit execution directory and apply workspace scope to classified recovery invocations without reinterpreting positional text, preserve an explicit scope, omit commands containing protected or unclassified values, and leave opaque external commands unchanged.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/recovery-commands-preserve-classified-arguments`.

## Evidence

Memory checks using example (per-change).

The production scope projection reads the registered CLI tree and renders classified invocation data without executing a subprocess.
