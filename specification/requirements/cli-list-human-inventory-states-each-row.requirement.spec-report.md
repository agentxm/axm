---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/human-inventory-states-each-row.requirement.spec.md#the-inventory-separates-management-from-operational-status"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The inventory separates management from operational status

## Statement

Root and type-specific human inventories shall open with the selection count and shared agent display names, grouping by type when listing multiple types. They shall retain full extension identities and type-specific details. Count local MCP connections separately from extension rows, identify inline-only connection groups, and place inline connections outside direct installs when grouping by pack. A disabled inline connection may be absent without a missing package warning. Styled inventories shall emphasize each type heading once, subdue group counts, identifier prefixes and management details, and omit icons that would stand alone above a pack reference. A type or agent selection with no matches shall name the selection and offer a broader inventory, while an uninitialized project shall offer initialization. Management shall name the contributing pack, qualifying ambiguous names by publisher, retaining direct declarations and summarizing additional packs as +N until expanded with --verbose. Pack rows shall show active member counts or identify unknown counts. With --by-pack, AXM shall group members under each contributing pack, separate direct-only declarations, and count shared items once in the summary. Each row shall identify management separately from missing, unknown, disabled or unexpected installations. Unknown presence alone shall neither count as detected drift nor prompt a repair. A table with no such exceptions shall omit Status. Ordinary source labels shall name the registry without repeating the identity except where a local MCP connection must identify its source. Verbose output shall recover optional details hidden by terminal width. AXM shall offer bundled recovery for the missing bundled AXM skill and axm lint for other local problems it explains. An unpinned GitHub source may show its repository when the extension name identifies its subpath. Verbose output shall retain the complete locator.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/human-inventory-states-each-row`.

- [`cli/list/human-inventory-reports-local-state`](<cli-list-human-inventory-reports-local-state.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

The list view is a pure function of the inventory document, so the rendered document decides the obligation in memory.

## Verification

- [Memory checks in human-inventory-states-each-row.test.ts](<../../apps/cli/src/root/list/human-inventory-states-each-row.test.ts>)

---

[View source](<../../specs/requirements/cli/list/human-inventory-states-each-row.requirement.spec.md#the-inventory-separates-management-from-operational-status>)
