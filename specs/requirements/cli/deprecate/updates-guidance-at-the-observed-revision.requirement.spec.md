---
type: requirement-spec
id: cli_deprecate_updates-guidance-at-the-observed-revision
verification:
  - name: "Acceptance memory checks in updates-guidance-at-the-observed-revision.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/deprecation/updates-guidance-at-the-observed-revision.test.ts
  - name: "Additional process checks in workspace-registry-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts
---

# Deprecation edits preserve omitted guidance at the observed revision

## Statement

The deprecate command shall compose the requested message and replacement edits with the observed guidance, preserve omitted and concealed replacement information, condition the write on the observed revision, and report the Registry's acknowledged transition, carrying the publisher guidance the Registry acknowledged.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/deprecate/updates-guidance-at-the-observed-revision`.

- [`apps/cli/src/root/lifecycle/command.ts`](../../../../apps/cli/src/root/lifecycle/command.ts)

- `apps/cli/src/root/lifecycle/command.test.ts`

## Evidence

Memory checks using example, contract (per-change).

The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.

Whether a person sees the acknowledged guidance presented as result information rather than as a warning is the application's rendering of this transition, not the transition itself, so it is not observed here. To close this gap, the CLI owns evidence, beside its lifecycle renderer, that acknowledged publisher guidance is presented as information and raises no warning.
