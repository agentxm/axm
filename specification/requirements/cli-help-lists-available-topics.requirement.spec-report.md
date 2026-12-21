---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/lists-available-topics.requirement.spec.md#help-lists-the-available-topics-and-how-to-read-them"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Help lists the available topics and how to read them

## Statement

When invoked without a target, help shall list every bundled topic with a description and an invocation for reading a topic.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/lists-available-topics`.

- [`apps/cli/help/README.md`](<../../apps/cli/help/README.md>)

- `apps/cli/src/root/help/command.test.ts`

## Evidence

Process checks using contract, example (per-change).

The built CLI emits its topic index; an independent inventory of published Markdown and schema sources detects missing, duplicate, and extra entries.

## Verification

- [Process checks in lists-available-topics.e2e.test.ts](<../../apps/cli-e2e/src/help/lists-available-topics.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/help/lists-available-topics.requirement.spec.md#help-lists-the-available-topics-and-how-to-read-them>)
