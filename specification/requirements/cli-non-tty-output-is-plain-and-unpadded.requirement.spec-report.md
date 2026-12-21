---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/non-tty-output-is-plain-and-unpadded.requirement.spec.md#a-stream-that-is-not-a-terminal-receives-plain-unbounded-human-output"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A stream that is not a terminal receives plain, unbounded human output

## Statement

When a standard stream receiving human output is not a terminal, AXM shall write no ANSI escape sequence to it and shall not wrap, truncate, or pad any line to a terminal width.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/non-tty-output-is-plain-and-unpadded`.

## Evidence

Platform checks using example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Open questions

When a stream is a capable terminal, should CI prohibit styling even when FORCE_COLOR explicitly requests it? Earlier environment help described unconditional plain CI output, while the resolver permits that terminal override; this requirement governs pipes and does not decide terminal precedence.

## Verification

- [Platform checks in non-tty-output-is-plain-and-unpadded.test.ts](<../../apps/cli/src/screen/non-tty-output-is-plain-and-unpadded.test.ts>)

---

[View source](<../../specs/requirements/cli/non-tty-output-is-plain-and-unpadded.requirement.spec.md#a-stream-that-is-not-a-terminal-receives-plain-unbounded-human-output>)
