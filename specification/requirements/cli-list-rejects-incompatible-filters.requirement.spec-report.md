---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/rejects-incompatible-filters.requirement.spec.md#list-rejects-incompatible-remote-filters"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# List rejects incompatible remote filters

## Statement

When the outdated filter is combined with deprecated or archived lifecycle filters, AXM shall reject the list invocation as a usage failure before querying Registry state.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/rejects-incompatible-filters`.

- `apps/cli/src/root/list/command.test.ts`

- [`apps/cli/src/root/list/command.ts`](<../../apps/cli/src/root/list/command.ts>)

## Evidence

Memory checks using example (per-change).

The built CLI publishes and installs fixture extensions in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.

## Verification

- [Acceptance memory checks in rejects-incompatible-filters.test.ts](<../../apps/cli/src/root/list/rejects-incompatible-filters.test.ts>)
- [Additional process checks in list-lifecycle.e2e.test.ts](<../../apps/cli-e2e/src/list-lifecycle.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/list/rejects-incompatible-filters.requirement.spec.md#list-rejects-incompatible-remote-filters>)
