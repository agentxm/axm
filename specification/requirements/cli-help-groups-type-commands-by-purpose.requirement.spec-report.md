---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/groups-type-commands-by-purpose.requirement.spec.md#extension-command-groups-separate-management-from-authoring"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Extension command groups separate management from authoring

## Statement

Each extension type shall present management before authoring, order the shared management commands as install, update, uninstall, list, show, check, enable, and disable, then its additional management commands, and order authoring as new, import when supported, additional authoring commands, and publish. Human and machine help shall preserve these groups and order. Expressive root help shall identify the seven type commands with their extension headings while keeping command names undecorated in machine help.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/groups-type-commands-by-purpose`.

- [`cli/command-help-is-complete`](<cli-command-help-is-complete.requirement.spec-report.md>)

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in groups-type-commands-by-purpose.test.ts](<../../apps/cli/src/root/help/groups-type-commands-by-purpose.test.ts>)

---

[View source](<../../specs/requirements/cli/help/groups-type-commands-by-purpose.requirement.spec.md#extension-command-groups-separate-management-from-authoring>)
