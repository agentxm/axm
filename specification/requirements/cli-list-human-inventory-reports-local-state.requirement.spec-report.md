---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/human-inventory-reports-local-state.requirement.spec.md#human-inventories-report-local-state-without-assessment-columns"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Human inventories report local state without assessment columns

## Statement

When an ordinary inventory is rendered for a person, AXM shall omit unrequested native-inspection columns and remote Assessment and Guidance columns while retaining local missing or leftover diagnostics.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/human-inventory-reports-local-state`.

- [`cli/list/ordinary-inventory-is-local`](<cli-list-ordinary-inventory-is-local.requirement.spec-report.md>)

- [`apps/cli/src/root/list/command.ts`](<../../apps/cli/src/root/list/command.ts>)
- Supersedes `cli/list/human-inventory-points-to-deprecation-guidance`.

## Evidence

Platform checks using example (per-change).

The production inventory handler reads native workspace state and emits human output through recording streams.

## Verification

- [Platform checks in human-inventory-reports-local-state.test.ts](<../../apps/cli/src/root/list/human-inventory-reports-local-state.test.ts>)

---

[View source](<../../specs/requirements/cli/list/human-inventory-reports-local-state.requirement.spec.md#human-inventories-report-local-state-without-assessment-columns>)
