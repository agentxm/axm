---
type: requirement-spec
id: registry-client_contract-snapshot-matches-its-recorded-digest
verification:
  - name: "Repository checks in registry-contract-snapshot-matches-its-recorded-digest.test.ts"
    source: ../../../packages/supporting/registry-client/src/registry-contract-snapshot-matches-its-recorded-digest.test.ts
---

# The tracked Registry contract matches its recorded digest

## Statement

The tracked Registry contract document shall be stored in its canonical form, two-space indented JSON followed by a newline, and its SHA-256 digest shall equal the digest recorded beside it, so the contract the client is generated from can be compared with the contract a Registry serves.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Dependable change process](../../axm.system.spec.md#dependable-change-process)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `registry-client/contract-snapshot-matches-its-recorded-digest`.

- [`packages/supporting/registry-client/scripts/sync-registry-spec.ts`](../../../packages/supporting/registry-client/scripts/sync-registry-spec.ts)

## Evidence

Repository checks using contract (per-change).

Only the committed contract snapshot and the committed digest record show which Registry contract the public client was generated from.
