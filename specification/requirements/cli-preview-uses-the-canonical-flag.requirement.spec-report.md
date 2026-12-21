---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/preview-uses-the-canonical-flag.requirement.spec.md#assessment-uses-its-declared-flag-on-every-command"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Assessment uses its declared flag on every command

## Statement

Commands that assess their change without applying it shall accept --preview. Commands without a --preview assessment shall reject that flag, every command that offers preapproval shall accept --yes while every command without one shall reject it, and rendered help shall list --preview and --yes on exactly the commands whose capabilities declare them. Preview help shall use the shared description Show what would change without applying it.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/preview-uses-the-canonical-flag`.

- [`cli/command-help-is-complete`](<cli-command-help-is-complete.requirement.spec-report.md>)

## Evidence

Memory checks using contract (per-change).

## Verification

- [Memory checks in preview-uses-the-canonical-flag.test.ts](<../../apps/cli/src/root/shared/preview-uses-the-canonical-flag.test.ts>)

---

[View source](<../../specs/requirements/cli/preview-uses-the-canonical-flag.requirement.spec.md#assessment-uses-its-declared-flag-on-every-command>)
