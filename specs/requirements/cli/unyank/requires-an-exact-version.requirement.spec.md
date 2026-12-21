---
type: requirement-spec
id: cli_unyank_requires-an-exact-version
verification:
  - name: "Memory checks in unyank-requires-an-exact-version.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/yank/unyank-requires-an-exact-version.test.ts
---

# Unyank restores only the explicitly identified version

## Statement

The unyank command shall require an exact semantic version, request restoration only for that version, and report restoration only after the Registry acknowledges the request.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/unyank/requires-an-exact-version`.

- [`apps/cli/src/root/lifecycle/command.ts`](../../../../apps/cli/src/root/lifecycle/command.ts)

- `apps/cli/src/root/lifecycle/command.test.ts`

## Evidence

Memory checks using example, contract (per-change).
