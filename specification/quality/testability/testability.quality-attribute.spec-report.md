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

Measure elapsed time separately from total execution work. The budget for the fast acceptance cases is 360 seconds summed over their Vitest file durations on the reference run. The JUnit suite reports provide those durations.

---

[View source](<../../../specs/quality/testability/testability.quality-attribute.spec.md#testability>)
