---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/groups-show-help-without-executing.requirement.spec.md#command-groups-expose-their-leaves-without-executing-an-operation"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Command groups expose their leaves without executing an operation

## Statement

Invoking the token or instructions group without a subcommand shall show group help without reading credentials, inspecting workspace state, or executing a mutation. Token inspection shall belong to token show, and instruction-file inspection shall belong to instructions status. Group examples shall name a leaf.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/groups-show-help-without-executing`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in groups-show-help-without-executing.test.ts](<../../apps/cli/src/root/shared/groups-show-help-without-executing.test.ts>)

---

[View source](<../../specs/requirements/cli/groups-show-help-without-executing.requirement.spec.md#command-groups-expose-their-leaves-without-executing-an-operation>)
