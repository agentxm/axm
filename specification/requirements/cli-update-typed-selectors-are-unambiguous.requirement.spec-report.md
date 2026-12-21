---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/typed-selectors-are-unambiguous.requirement.spec.md#typed-updates-distinguish-exact-sources-from-repeated-local-name-filters"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Typed updates distinguish exact sources from repeated local-name filters

## Statement

Every typed update command shall expose --source for an exact source-only selector, positional names for installed names or globs, and --reinstall for reacquisition. Root update shall expose --reinstall; no install route shall expose --reinstall.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/typed-selectors-are-unambiguous`.

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in typed-selectors-are-unambiguous.test.ts](<../../apps/cli/src/root/update/typed-selectors-are-unambiguous.test.ts>)

---

[View source](<../../specs/requirements/cli/update/typed-selectors-are-unambiguous.requirement.spec.md#typed-updates-distinguish-exact-sources-from-repeated-local-name-filters>)
