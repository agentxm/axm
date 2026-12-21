---
type: requirement-spec
id: cli_install_requires-explicit-source
verification:
  - name: "Memory checks in requires-explicit-source.test.ts"
    source: ../../../../apps/cli/src/root/install/requires-explicit-source.test.ts
---

# Installation requires an explicit source

## Statement

Root install and all seven type-specific install commands shall require a source and shall reject --reinstall. They shall acquire from that explicit source, rather than treating source omission as a configured workspace sweep. Help shall describe source acquisition and show required source usage.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/requires-explicit-source`.

## Evidence

Memory checks using contract, decision-table (per-change).
