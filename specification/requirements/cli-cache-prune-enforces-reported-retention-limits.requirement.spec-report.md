---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/cache/prune/enforces-reported-retention-limits.requirement.spec.md#the-archive-cache-reports-and-enforces-its-retention-limits"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The archive cache reports and enforces its retention limits

## Statement

The archive cache shall report its entry count, byte total, and effective size and age limits, and pruning shall remove expired archives and excess archive storage up to those limits while preserving archives in active use and unrelated files, then report the removed and remaining entry and byte totals.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/cache/prune/enforces-reported-retention-limits`.

- [`packages/supporting/registry-client/src/archive-cache.ts`](<../../packages/supporting/registry-client/src/archive-cache.ts>)
- Supersedes `cli/cache/status/reports-usage-and-effective-limits`.

## Evidence

Platform checks using example, contract (per-change).

Production cache accounting and pruning observe real archive bytes, timestamps and sparse files in a native temporary cache, including active-entry preservation.

## Open questions

Should removal of the oldest archives first and the exact expiration boundary be product guarantees? The current implementation chooses both; this requirement establishes the externally reported limits without fixing those choices.

## Verification

- [Platform checks in enforces-reported-retention-limits.test.ts](<../../packages/supporting/registry-client/src/archive-cache/enforces-reported-retention-limits.test.ts>)

---

[View source](<../../specs/requirements/cli/cache/prune/enforces-reported-retention-limits.requirement.spec.md#the-archive-cache-reports-and-enforces-its-retention-limits>)
