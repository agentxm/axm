---
type: requirement-spec
id: cli_cache_verify_removes-only-corrupt-archives
verification:
  - name: "Platform checks in removes-only-corrupt-archives.test.ts"
    source: ../../../../../packages/supporting/registry-client/src/archive-cache/removes-only-corrupt-archives.test.ts
---

# Cache verification removes corrupt archives and preserves valid content

## Statement

The cache verify command shall compare every cached archive with its recorded integrity, remove entries whose integrity is invalid or mismatched, retain matching entries and unrelated files, and report the checked, valid, and removed counts.

## Applies to

**Targets:** [Registry Client](../../../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/cache/verify/removes-only-corrupt-archives`.

- [`packages/supporting/registry-client/src/archive-cache.ts`](../../../../../packages/supporting/registry-client/src/archive-cache.ts)

## Evidence

Platform checks using example, contract (per-change).

Production cache verification reads and removes actual archive bytes in a native temporary cache and preserves unrelated files.
