---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/type-shows-report-source-and-version.requirement.spec.md#type-inspection-distinguishes-source-and-observed-version"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Type inspection distinguishes source and observed version

## Statement

When inspecting one configured skill, package-backed MCP connection, subagent, rule, hook, or Knowledge bundle, AXM shall report its local identity, activation, source, and accepted version separately from the matching observed manifest version.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-shows-report-source-and-version`.

- `apps/cli/src/root/shared/extension-show.test.ts`

- [`packages/core/workspace-features/src/inspection/show/local-inspection.ts`](<../../packages/core/workspace-features/src/inspection/show/local-inspection.ts>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in type-shows-report-source-and-version.test.ts](<../../packages/core/workspace-features/src/inspection/type-shows-report-source-and-version.test.ts>)

---

[View source](<../../specs/requirements/cli/type-shows-report-source-and-version.requirement.spec.md#type-inspection-distinguishes-source-and-observed-version>)
