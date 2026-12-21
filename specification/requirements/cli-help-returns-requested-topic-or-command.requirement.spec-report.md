---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/returns-requested-topic-or-command.requirement.spec.md#help-returns-the-requested-topic-or-command-guidance"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Help returns the requested topic or command guidance

## Statement

When help names a published topic or supported command path, AXM shall return that content or command help, and shall reject an unknown target with an invocation that lists available topics.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/returns-requested-topic-or-command`.

- [`apps/cli/src/root/help/command.ts`](<../../apps/cli/src/root/help/command.ts>)

- `apps/cli/src/root/help/command.test.ts`

## Evidence

Process checks using example, decision-table (per-change).

Built CLI calls verify target parsing, published source content, equivalent nested command help, and execution of the recovery invocation.

## Open questions

Which target takes precedence when a single word names both a topic and a command? These examples do not establish that collision policy.

## Verification

- [Process checks in returns-requested-topic-or-command.e2e.test.ts](<../../apps/cli-e2e/src/help/returns-requested-topic-or-command.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/help/returns-requested-topic-or-command.requirement.spec.md#help-returns-the-requested-topic-or-command-guidance>)
