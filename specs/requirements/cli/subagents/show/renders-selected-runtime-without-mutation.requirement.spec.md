---
type: requirement-spec
id: cli_subagents_show_renders-selected-runtime-without-mutation
verification:
  - name: "Platform checks in render-subagent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/inspection/show/render-subagent.test.ts
---

# Subagent render inspection compiles one runtime without writing state

## Statement

When subagents show selects --render for a catalog runtime, AXM shall compile the subagent's selected implementation for that runtime and scope, even if the runtime is not configured, reporting its mode, native identity, source dependencies, output paths and complete output content. Unsupported placement or implementation shall be reported explicitly. Render inspection shall not change package content, configuration, lock state, receipts or native files.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)
- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../../axm.system.spec.md#machine-automation)
- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `cli/subagents/show/renders-selected-runtime-without-mutation`.

- [`cli/type-shows-report-source-and-version`](../../type-shows-report-source-and-version.requirement.spec.md)

## Evidence

Platform checks using example, decision-table (per-change).

The query runs with real canonical files and workspace services; complete before/after snapshots observe read-only behavior without process or network effects.
