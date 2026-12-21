---
type: requirement-spec
id: cli_update_typed-selectors-are-unambiguous
verification:
  - name: "Memory checks in typed-selectors-are-unambiguous.test.ts"
    source: ../../../../apps/cli/src/root/update/typed-selectors-are-unambiguous.test.ts
---

# Typed updates distinguish exact sources from repeated local-name filters

## Statement

Every typed update command shall expose --source for an exact source-only selector, positional names for installed names or globs, and --reinstall for reacquisition. Root update shall expose --reinstall; no install route shall expose --reinstall.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/typed-selectors-are-unambiguous`.

## Evidence

Memory checks using contract, decision-table (per-change).
