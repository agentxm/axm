---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry-client/contract-snapshot-matches-its-recorded-digest.requirement.spec.md#the-tracked-registry-contract-matches-its-recorded-digest"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The tracked Registry contract matches its recorded digest

## Statement

The tracked Registry contract document shall be stored in its canonical form, two-space indented JSON followed by a newline, and its SHA-256 digest shall equal the digest recorded beside it, so the contract the client is generated from can be compared with the contract a Registry serves.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Dependable change process](<../goals.md#dependable-change-process>)

## Rationale

Maintainers need repeatable evidence for the exact change under consideration.

### Origin

Established as `registry-client/contract-snapshot-matches-its-recorded-digest`.

- [`packages/supporting/registry-client/scripts/sync-registry-spec.ts`](<../../packages/supporting/registry-client/scripts/sync-registry-spec.ts>)

## Evidence

Repository checks using contract (per-change).

Only the committed contract snapshot and the committed digest record show which Registry contract the public client was generated from.

## Verification

- [Repository checks in registry-contract-snapshot-matches-its-recorded-digest.test.ts](<../../packages/supporting/registry-client/src/registry-contract-snapshot-matches-its-recorded-digest.test.ts>)

---

[View source](<../../specs/requirements/registry-client/contract-snapshot-matches-its-recorded-digest.requirement.spec.md#the-tracked-registry-contract-matches-its-recorded-digest>)
