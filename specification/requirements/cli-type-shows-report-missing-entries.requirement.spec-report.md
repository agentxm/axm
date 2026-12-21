---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/type-shows-report-missing-entries.requirement.spec.md#type-inspection-identifies-missing-entries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Type inspection identifies missing entries

## Statement

When a skills show, mcps show, subagents show, rules show, hooks show, or knowledge show target has no configured, installed, or detected local entry, AXM shall emit an inspection result retaining the selected request as not-found, exit with code 3, and provide a read-only command for inspecting the available entries.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-shows-report-missing-entries`.

- `apps/cli/src/root/shared/extension-show.test.ts`

- [`apps/cli/src/root/shared/extension-show.ts`](<../../apps/cli/src/root/shared/extension-show.ts>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in type-shows-report-missing-entries.test.ts](<../../apps/cli/src/root/shared/type-shows-report-missing-entries.test.ts>)

---

[View source](<../../specs/requirements/cli/type-shows-report-missing-entries.requirement.spec.md#type-inspection-identifies-missing-entries>)
