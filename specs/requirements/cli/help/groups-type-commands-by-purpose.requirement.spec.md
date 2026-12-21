---
type: requirement-spec
id: cli_help_groups-type-commands-by-purpose
verification:
  - name: "Memory checks in groups-type-commands-by-purpose.test.ts"
    source: ../../../../apps/cli/src/root/help/groups-type-commands-by-purpose.test.ts
---

# Extension command groups separate management from authoring

## Statement

Each extension type shall present management before authoring, order the shared management commands as install, update, uninstall, list, show, check, enable, and disable, then its additional management commands, and order authoring as new, import when supported, additional authoring commands, and publish. Human and machine help shall preserve these groups and order. Expressive root help shall identify the seven type commands with their extension headings while keeping command names undecorated in machine help.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../../axm.system.spec.md#knowledge-access)
- [Extension adoption](../../../axm.system.spec.md#extension-adoption)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/groups-type-commands-by-purpose`.

- [`cli/command-help-is-complete`](../command-help-is-complete.requirement.spec.md)

## Evidence

Memory checks using contract, decision-table (per-change).
