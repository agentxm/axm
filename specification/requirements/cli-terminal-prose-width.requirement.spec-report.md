---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/terminal-prose-width.requirement.spec.md#explanations-stay-readable-on-wide-terminals"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Explanations stay readable on wide terminals

## Statement

AXM shall wrap human result prose within the smaller of the terminal width and 96 display cells, preserving copyable values whole and leaving redirected output at natural width.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/terminal-prose-width`.

- [`cli/non-tty-output-is-plain-and-unpadded`](<cli-non-tty-output-is-plain-and-unpadded.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

The formatted lines expose the display width and content at each destination.

## Verification

- [Memory checks in terminal-prose-width.test.ts](<../../apps/cli/src/screen/terminal-prose-width.test.ts>)

---

[View source](<../../specs/requirements/cli/terminal-prose-width.requirement.spec.md#explanations-stay-readable-on-wide-terminals>)
