---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/subagents/show/renders-selected-runtime-without-mutation.requirement.spec.md#subagent-render-inspection-compiles-one-runtime-without-writing-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Subagent render inspection compiles one runtime without writing state

## Statement

When subagents show selects --render for a catalog runtime, AXM shall compile the subagent's selected implementation for that runtime and scope, even if the runtime is not configured, reporting its mode, native identity, source dependencies, output paths and complete output content. Unsupported placement or implementation shall be reported explicitly. Render inspection shall not change package content, configuration, lock state, receipts or native files.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `cli/subagents/show/renders-selected-runtime-without-mutation`.

- [`cli/type-shows-report-source-and-version`](<cli-type-shows-report-source-and-version.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

The query runs with real canonical files and workspace services; complete before/after snapshots observe read-only behavior without process or network effects.

## Verification

- [Platform checks in render-subagent.test.ts](<../../packages/core/workspace-features/src/inspection/show/render-subagent.test.ts>)

---

[View source](<../../specs/requirements/cli/subagents/show/renders-selected-runtime-without-mutation.requirement.spec.md#subagent-render-inspection-compiles-one-runtime-without-writing-state>)
