---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/registry-mutations-share-transition-contract.requirement.spec.md#registry-mutations-report-one-acknowledged-transition-contract"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Registry mutations report one acknowledged transition contract

## Statement

All eight published-extension Registry mutation commands shall emit registry-transition-v1 with their action, Registry origin, unversioned fqn, acknowledged before/after state, changed or already-current disposition, revision, message, and restorable false. An exact version shall appear separately as version. The CLI shall preserve acknowledged no-op outcomes and shall not emit superseded target, authority, or result fields.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/registry-mutations-share-transition-contract`.

- [`apps/cli/src/machine-output-contracts.ts`](<../../apps/cli/src/machine-output-contracts.ts>)

## Evidence

Platform checks using contract, decision-table (per-change).

Production Registry mutation handlers share native temporary workspace settlement and recorded service ports; persisted state and transition outcomes are observed together.

## Verification

- [Platform checks in registry-mutations-share-transition-contract.test.ts](<../../apps/cli/src/root/lifecycle/registry-mutations-share-transition-contract.test.ts>)

---

[View source](<../../specs/requirements/cli/registry-mutations-share-transition-contract.requirement.spec.md#registry-mutations-report-one-acknowledged-transition-contract>)
