---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/results-stand-alone-on-stdout.requirement.spec.md#a-captured-result-remains-useful-without-the-interactive-transcript"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A captured result remains useful without the interactive transcript

## Statement

When AXM produces a primary human result, stdout shall contain that result's selected facts, findings, disposition and recovery without depending on activity or diagnostic context on stderr, including previews and unsuccessful assessments.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/results-stand-alone-on-stdout`.

- [`cli/non-success-results-name-a-fitting-recovery`](<cli-non-success-results-name-a-fitting-recovery.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in results-stand-alone-on-stdout.test.ts](<../../apps/cli/src/screen/results-stand-alone-on-stdout.test.ts>)

---

[View source](<../../specs/requirements/cli/results-stand-alone-on-stdout.requirement.spec.md#a-captured-result-remains-useful-without-the-interactive-transcript>)
