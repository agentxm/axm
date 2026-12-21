---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/requires-explicit-source.requirement.spec.md#installation-requires-an-explicit-source"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installation requires an explicit source

## Statement

Root install and all seven type-specific install commands shall require a source and shall reject --reinstall. They shall acquire from that explicit source, rather than treating source omission as a configured workspace sweep. Help shall describe source acquisition and show required source usage.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/requires-explicit-source`.

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in requires-explicit-source.test.ts](<../../apps/cli/src/root/install/requires-explicit-source.test.ts>)

---

[View source](<../../specs/requirements/cli/install/requires-explicit-source.requirement.spec.md#installation-requires-an-explicit-source>)
