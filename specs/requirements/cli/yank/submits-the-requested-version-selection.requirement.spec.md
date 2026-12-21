---
type: requirement-spec
id: cli_yank_submits-the-requested-version-selection
verification:
  - name: "Acceptance memory checks in submits-the-requested-version-selection.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/yank/submits-the-requested-version-selection.test.ts
  - name: "Additional process checks in workspace-registry-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts
---

# Yank submits the explicit version selection and publisher guidance

## Statement

The yank command shall require an exact version unless all available versions are explicitly selected, submit only that selection with the supplied category and message, and report the acknowledged selection without claiming that future versions were yanked.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/yank/submits-the-requested-version-selection`.

- [`apps/cli/src/root/lifecycle/command.ts`](../../../../apps/cli/src/root/lifecycle/command.ts)

- `apps/cli/src/root/lifecycle/command.test.ts`

## Evidence

Memory checks using example, contract (per-change).

The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.
