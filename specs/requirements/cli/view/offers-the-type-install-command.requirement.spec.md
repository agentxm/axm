---
type: requirement-spec
id: cli_view_offers-the-type-install-command
verification:
  - name: "Platform checks in offers-the-type-install-command.test.ts"
    source: ../../../../apps/cli/src/root/view/offers-the-type-install-command.test.ts
---

# View offers the extension type’s install command

## Statement

When viewing an installable extension, AXM shall offer an install command on the route that extension type's command group registers, so the suggestion can be run as printed.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person inspecting a candidate needs an accurate account of its identity and availability before committing to it.

### Origin

Established as `cli/view/offers-the-type-install-command`.

- [`apps/cli/src/app.ts`](../../../../apps/cli/src/app.ts)

- [`packages/core/workspace-features/src/inspection/view/view-extension.ts`](../../../../packages/core/workspace-features/src/inspection/view/view-extension.ts)

## Evidence

Platform checks using decision-table, example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
