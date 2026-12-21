---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/output-preserves-committed-history.requirement.spec.md#cli-output-preserves-the-story-already-told"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# CLI output preserves the story already told

## Statement

AXM human output shall preserve committed context, phase dispositions, decisions and exceptions in emission order through later activity, interaction, resize and settlement, replace only active controls or activity during animation, append each observed failure reason or identify an earlier unit with the same reported failure, and defer reasonless failures and reasonless acquisition stops to the final result at normal detail.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

The terminal retains enough scrollback for the invocation.

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/output-preserves-committed-history`.

- [`cli/unsettled-units-state-their-reason`](<cli-unsettled-units-state-their-reason.requirement.spec-report.md>)
- Supersedes `cli/live-progress-retains-settled-units`.

## Evidence

Memory checks using example (per-change).

Headless terminal replay interprets emitted control bytes but cannot establish every terminal's resize/reflow behavior. To close this gap, representative real-terminal and PTY resize observations supplement emulator evidence.

## Verification

- [Memory checks in output-preserves-committed-history.test.ts](<../../apps/cli/src/screen/output-preserves-committed-history.test.ts>)

---

[View source](<../../specs/requirements/cli/output-preserves-committed-history.requirement.spec.md#cli-output-preserves-the-story-already-told>)
