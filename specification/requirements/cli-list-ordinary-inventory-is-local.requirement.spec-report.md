---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/ordinary-inventory-is-local.requirement.spec.md#ordinary-listings-report-local-state-without-registry-assessment"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Ordinary listings report local state without registry assessment

## Statement

When an ordinary inventory is requested, AXM shall report the local inventory without consulting remote sources, verifying native currency, or inspecting Knowledge document contents, with explicit not-requested inspection and not-checked remote assessment; current presence and configured or observed agent associations shall remain visible. Unreadable presence shall remain unknown through inspection and shall not establish a missing installation or projection.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/ordinary-inventory-is-local`.

- `apps/cli/src/root/list/command.test.ts`

- [`packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`](<../../packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts>)
- Supersedes `cli/list/ordinary-inventory-identifies-deprecation`.

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

The built CLI publishes and installs fixture extensions in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.

The compiled CLI inspects a real installed local Skill while its configured Registry returns 503 to every request. An independent HTTP journal stays empty for local inspection and observes an explicit remote-read control.

A Skill installed from a controlled Registry is visible through overlapping native discovery routes. Root and typed list and show must agree on distinct agents even after the Registry is removed.

## Verification

- [Acceptance platform checks in ordinary-inventory-is-local.test.ts](<../../packages/core/workspace-features/src/inspection/extension-list/ordinary-inventory-is-local.test.ts>)
- [Additional process checks in list-lifecycle.e2e.test.ts](<../../apps/cli-e2e/src/list-lifecycle.e2e.test.ts>)
- [Additional process checks in local-inspection-without-registry.e2e.test.ts](<../../apps/cli-e2e/src/local-inspection-without-registry.e2e.test.ts>)
- [Additional process checks in logical-agent-inventory.e2e.test.ts](<../../apps/cli-e2e/src/logical-agent-inventory.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/list/ordinary-inventory-is-local.requirement.spec.md#ordinary-listings-report-local-state-without-registry-assessment>)
