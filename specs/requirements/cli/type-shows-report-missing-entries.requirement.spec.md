---
type: requirement-spec
id: cli_type-shows-report-missing-entries
verification:
  - name: "Platform checks in type-shows-report-missing-entries.test.ts"
    source: ../../../apps/cli/src/root/shared/type-shows-report-missing-entries.test.ts
---

# Type inspection identifies missing entries

## Statement

When a skills show, mcps show, subagents show, rules show, hooks show, or knowledge show target has no configured, installed, or detected local entry, AXM shall emit an inspection result retaining the selected request as not-found, exit with code 3, and provide a read-only command for inspecting the available entries.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/type-shows-report-missing-entries`.

- `apps/cli/src/root/shared/extension-show.test.ts`

- [`apps/cli/src/root/shared/extension-show.ts`](../../../apps/cli/src/root/shared/extension-show.ts)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
