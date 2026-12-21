---
type: requirement-spec
id: system_architecture_public-system-depends-only-on-published-contracts
verification:
  - name: "Repository checks in public-system-depends-only-on-published-contracts.test.ts"
    source: ../../../../scripts/public-system-depends-only-on-published-contracts.test.ts
---

# The public system depends on private platform responsibilities only through published contracts

## Statement

The public AXM system shall depend on private platform responsibilities only through published packages and through clients generated from contract documents tracked in this repository, and no workspace package shall reference a private package or a filesystem path outside the repository.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Dependable change process](../../../axm.system.spec.md#dependable-change-process)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `system/architecture/public-system-depends-only-on-published-contracts`.

## Evidence

Repository checks using contract (per-change).

Only the committed package manifests, the tracked contract documents, and the tracked generated clients show what the public system actually depends on.
