---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/cache/verify/removes-only-corrupt-archives.requirement.spec.md#cache-verification-removes-corrupt-archives-and-preserves-valid-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Cache verification removes corrupt archives and preserves valid content

## Statement

The cache verify command shall compare every cached archive with its recorded integrity, remove entries whose integrity is invalid or mismatched, retain matching entries and unrelated files, and report the checked, valid, and removed counts.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/cache/verify/removes-only-corrupt-archives`.

- [`packages/supporting/registry-client/src/archive-cache.ts`](<../../packages/supporting/registry-client/src/archive-cache.ts>)

## Evidence

Platform checks using example, contract (per-change).

Production cache verification reads and removes actual archive bytes in a native temporary cache and preserves unrelated files.

## Verification

- [Platform checks in removes-only-corrupt-archives.test.ts](<../../packages/supporting/registry-client/src/archive-cache/removes-only-corrupt-archives.test.ts>)

---

[View source](<../../specs/requirements/cli/cache/verify/removes-only-corrupt-archives.requirement.spec.md#cache-verification-removes-corrupt-archives-and-preserves-valid-content>)
