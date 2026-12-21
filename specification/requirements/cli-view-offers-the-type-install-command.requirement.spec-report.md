---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/view/offers-the-type-install-command.requirement.spec.md#view-offers-the-extension-types-install-command"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# View offers the extension type’s install command

## Statement

When viewing an installable extension, AXM shall offer an install command on the route that extension type's command group registers, so the suggestion can be run as printed.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/offers-the-type-install-command`.

- [`apps/cli/src/app.ts`](<../../apps/cli/src/app.ts>)

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](<../../packages/core/workspace-features/src/inspection/view/view-extension.ts>)

## Evidence

Platform checks using decision-table, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in offers-the-type-install-command.test.ts](<../../apps/cli/src/root/view/offers-the-type-install-command.test.ts>)

---

[View source](<../../specs/requirements/cli/view/offers-the-type-install-command.requirement.spec.md#view-offers-the-extension-types-install-command>)
