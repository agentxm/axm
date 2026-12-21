---
generated_by: dotspec
type: system-quality-attribute-spec-report
source: "../../../specs/quality/testability/testability.quality-attribute.spec.md#testability"
---
[AXM](<../../axm.system.spec-report.md>) › [Quality attributes](<../../axm.system.spec-report.md#quality-attributes>)

# Testability

## Definition

A contributor should be able to express a consequential case in the language of the
feature, run its owning target locally, and understand a failure from the expected
outcome, the observed outcome, and a small fixture.

Use real domain collaborators for pure decisions. Control time, Registry responses, or
other variable inputs at their existing boundaries when repeatability depends on them.
Use a temporary real filesystem for permissions, symlinks, and rollback. Use a CLI process
when the claim concerns process startup, exit status, terminal output, or packaging.
[Testing guidance](<../../../skills/testing/src/SKILL.md>), [specification contract](<../../axm.system.spec-report.md>).

**Example.** Exercise combinations of shared Pack membership at the resolution boundary.
Keep a real workspace case that proves the surviving member still resolves through its
native link. Standing evidence should detect a broken membership rule or link and survive a helper
rename, a test-title edit, or an equivalent file move. Where a runner must join evidence
from multiple boundaries, use the existing requirement identity and the observed outcome.

Assess feedback time from starting the owning target to seeing an actionable result,
including setup. When a suite feels slow, measure that loop on a named host. Move repeated
cases to a cheaper boundary where it gives the same evidence, retaining the case that
needs the real boundary. [Repository task interface](<../../../docs/guides/repository-task-interface.md>).

### Acceptance test budget

The manual `pnpm run bench:acceptance` workflow must fail when the sum of Vitest
file durations for acceptance examples exceeds 360 seconds. Count one file per requirement
with a `*.test.ts` verification procedure. Use its sole test file, or the one
named `Acceptance …` when several test procedures exist. Procedures named
`Additional …` contribute separate evidence and never enter the budget.

Measure the owning suites, including repository scripts and the isolated
inventory performance run. Use the file durations in their JUnit reports,
including the original durations of cached runs. A missing, ambiguous,
duplicate or invalid measurement fails the benchmark. Measure elapsed time to
feedback separately.

## Verification

- [Measure aggregate acceptance test time](<../../../benchmarks/acceptance-time.ts>)

---

[View source](<../../../specs/quality/testability/testability.quality-attribute.spec.md#testability>)
