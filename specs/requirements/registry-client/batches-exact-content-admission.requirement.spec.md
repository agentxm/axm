---
type: requirement-spec
id: registry-client_batches-exact-content-admission
verification:
  - name: "Acceptance memory checks in batches-exact-content-admission.test.ts"
    source: ../../../packages/supporting/registry-client/src/batches-exact-content-admission.test.ts
  - name: "Additional process checks in warm-restore-admission.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/warm-restore-admission.e2e.test.ts
---

# Logical exact-content admission retains independent outcomes across bounded exchanges

## Statement

AXM shall split a logical exact-content admission into requests of at most 100 items and 256 KiB, correlate outcomes by caller key, and retain each item's result independently across request boundaries while refusing all items in a malformed response batch.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/batches-exact-content-admission`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](../../../packages/supporting/registry-client/specs/registry-openapi.json)

## Evidence

Memory checks using contract, example (per-change).

The production client emits encoded HTTP requests to a recording transport. This proves wire shape and result mapping, not deployed server policy or real sockets.

A compiled CLI restores ten exact identities from its real warm archive cache. The independent HTTP Registry journal records batch membership and every wire request; the controlled server does not establish deployed policy behavior.
