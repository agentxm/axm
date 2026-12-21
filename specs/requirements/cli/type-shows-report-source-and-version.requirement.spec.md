---
type: requirement-spec
id: cli_type-shows-report-source-and-version
verification:
  - name: "Platform checks in type-shows-report-source-and-version.test.ts"
    source: ../../../packages/core/workspace-features/src/inspection/type-shows-report-source-and-version.test.ts
---

# Type inspection distinguishes source and observed version

## Statement

When inspecting one configured skill, package-backed MCP connection, subagent, rule, hook, or Knowledge bundle, AXM shall report its local identity, activation, source, and accepted version separately from the matching observed manifest version.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-shows-report-source-and-version`.

- `apps/cli/src/root/shared/extension-show.test.ts`

- [`packages/core/workspace-features/src/inspection/show/local-inspection.ts`](../../../packages/core/workspace-features/src/inspection/show/local-inspection.ts)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
