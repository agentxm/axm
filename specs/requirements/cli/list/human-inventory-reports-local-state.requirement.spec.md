---
type: requirement-spec
id: cli_list_human-inventory-reports-local-state
verification:
  - name: "Platform checks in human-inventory-reports-local-state.test.ts"
    source: ../../../../apps/cli/src/root/list/human-inventory-reports-local-state.test.ts
---

# Human inventories report local state without assessment columns

## Statement

When an ordinary inventory is rendered for a person, AXM shall omit unrequested native-inspection columns and remote Assessment and Guidance columns while retaining local missing or leftover diagnostics.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/human-inventory-reports-local-state`.

- [`cli/list/ordinary-inventory-is-local`](ordinary-inventory-is-local.requirement.spec.md)

- [`apps/cli/src/root/list/command.ts`](../../../../apps/cli/src/root/list/command.ts)
- Supersedes `cli/list/human-inventory-points-to-deprecation-guidance`.

## Evidence

Platform checks using example (per-change).

The production inventory handler reads native workspace state and emits human output through recording streams.
