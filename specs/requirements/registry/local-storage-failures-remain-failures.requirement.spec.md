---
type: requirement-spec
id: registry_local-storage-failures-remain-failures
quality_attributes: [reliability]
verification:
  - name: "Platform checks in local-storage-failures.test.ts"
    source: ../../../packages/supporting/registry-client/src/local-storage-failures.test.ts
---

# Local Registry storage failures remain failures

## Statement

AXM shall distinguish an absent local Registry entry from a failed existence or directory read, report an attributed operation failure for the latter instead of claiming absence or an empty catalog, and preserve existing publication files when index existence cannot be determined.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `registry/local-storage-failures-remain-failures`.

- [`cli/publish/preview-is-pure`](../cli/publish/preview-is-pure.requirement.spec.md)

## Evidence

Platform checks using example, contract (per-change).

Controlled FileSystem failures exercise the public local Registry client over temporary native files; byte and directory readback proves failed inspection preserves existing publications and releases the publication lock.
