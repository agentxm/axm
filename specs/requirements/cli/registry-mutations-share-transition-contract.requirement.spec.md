---
type: requirement-spec
id: cli_registry-mutations-share-transition-contract
verification:
  - name: "Platform checks in registry-mutations-share-transition-contract.test.ts"
    source: ../../../apps/cli/src/root/lifecycle/registry-mutations-share-transition-contract.test.ts
---

# Registry mutations report one acknowledged transition contract

## Statement

All eight published-extension Registry mutation commands shall emit registry-transition-v1 with their action, Registry origin, unversioned fqn, acknowledged before/after state, changed or already-current disposition, revision, message, and restorable false. An exact version shall appear separately as version. The CLI shall preserve acknowledged no-op outcomes and shall not emit superseded target, authority, or result fields.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Safe repetition](../../axm.system.spec.md#safe-repetition)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/registry-mutations-share-transition-contract`.

- [`apps/cli/src/machine-output-contracts.ts`](../../../apps/cli/src/machine-output-contracts.ts)

## Evidence

Platform checks using contract, decision-table (per-change).

Production Registry mutation handlers share native temporary workspace settlement and recorded service ports; persisted state and transition outcomes are observed together.
