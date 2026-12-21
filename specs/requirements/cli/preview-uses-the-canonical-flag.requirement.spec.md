---
type: requirement-spec
id: cli_preview-uses-the-canonical-flag
verification:
  - name: "Memory checks in preview-uses-the-canonical-flag.test.ts"
    source: ../../../apps/cli/src/root/shared/preview-uses-the-canonical-flag.test.ts
---

# Assessment uses its declared flag on every command

## Statement

Commands that assess their change without applying it shall accept --preview. Commands without a --preview assessment shall reject that flag, every command that offers preapproval shall accept --yes while every command without one shall reject it, and rendered help shall list --preview and --yes on exactly the commands whose capabilities declare them. Preview help shall use the shared description Show what would change without applying it.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/preview-uses-the-canonical-flag`.

- [`cli/command-help-is-complete`](command-help-is-complete.requirement.spec.md)

## Evidence

Memory checks using contract (per-change).
