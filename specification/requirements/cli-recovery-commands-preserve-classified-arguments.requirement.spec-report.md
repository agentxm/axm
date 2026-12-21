---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/recovery-commands-preserve-classified-arguments.requirement.spec.md#recovery-commands-preserve-classified-arguments-when-applying-workspace-scope"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Recovery commands preserve classified arguments when applying workspace scope

## Statement

AXM shall preserve an explicit execution directory and apply workspace scope to classified recovery invocations without reinterpreting positional text, preserve an explicit scope, omit commands containing protected or unclassified values, and leave opaque external commands unchanged.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/recovery-commands-preserve-classified-arguments`.

## Evidence

Memory checks using example (per-change).

The production scope projection reads the registered CLI tree and renders classified invocation data without executing a subprocess.

## Verification

- [Memory checks in scoped-command.test.ts](<../../apps/cli/src/root/shared/scoped-command.test.ts>)

---

[View source](<../../specs/requirements/cli/recovery-commands-preserve-classified-arguments.requirement.spec.md#recovery-commands-preserve-classified-arguments-when-applying-workspace-scope>)
