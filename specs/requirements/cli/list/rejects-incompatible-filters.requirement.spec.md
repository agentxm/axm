---
type: requirement-spec
id: cli_list_rejects-incompatible-filters
verification:
  - name: "Acceptance memory checks in rejects-incompatible-filters.test.ts"
    source: ../../../../apps/cli/src/root/list/rejects-incompatible-filters.test.ts
  - name: "Additional process checks in list-lifecycle.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/list-lifecycle.e2e.test.ts
---

# List rejects incompatible remote filters

## Statement

When the outdated filter is combined with deprecated or archived lifecycle filters, AXM shall reject the list invocation as a usage failure before querying Registry state.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/rejects-incompatible-filters`.

- `apps/cli/src/root/list/command.test.ts`

- [`apps/cli/src/root/list/command.ts`](../../../../apps/cli/src/root/list/command.ts)

## Evidence

Memory checks using example (per-change).

The built CLI publishes and installs fixture extensions in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.
