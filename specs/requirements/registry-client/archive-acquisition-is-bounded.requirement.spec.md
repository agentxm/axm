---
type: requirement-spec
id: registry-client_archive-acquisition-is-bounded
verification:
  - name: "Platform checks in archive-acquisition-is-bounded.test.ts"
    source: ../../../packages/supporting/registry-client/src/archive-acquisition-is-bounded.test.ts
---

# Archive acquisition refuses content that exceeds finite resource limits

## Statement

AXM shall declare finite compressed-body, expanded-content, and entry-count limits for Registry archives, refuse a body that exceeds the compressed-body or operation-wide buffered-archive limit with a typed resource failure before writing the target package tree, and release a buffered-archive reservation or concurrent-extraction slot when its holder is cancelled.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../axm.system.spec.md#safe-repetition)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/archive-acquisition-is-bounded`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

## Evidence

Platform checks using boundary-value, example (per-change).

Controlled archive bytes and a temporary filesystem make the admitted byte count, typed refusal, and absence of target writes directly observable.
