---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/human-result-spacing.requirement.spec.md#human-results-keep-related-lines-together-and-separate-independent-groups"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Human results keep related lines together and separate independent groups

## Statement

AXM shall put supporting facts directly below a result headline, keep headings and diagnostics with their details, and separate independent result blocks, diagnostics and next actions with one blank line even when a preview arrives in stages.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/human-result-spacing`.

- [`cli/results-stand-alone-on-stdout`](<cli-results-stand-alone-on-stdout.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

Recorded stdout preserves line boundaries across writes from the CLI formatter.

## Verification

- [Memory checks in human-result-spacing.test.ts](<../../apps/cli/src/screen/human-result-spacing.test.ts>)

---

[View source](<../../specs/requirements/cli/human-result-spacing.requirement.spec.md#human-results-keep-related-lines-together-and-separate-independent-groups>)
