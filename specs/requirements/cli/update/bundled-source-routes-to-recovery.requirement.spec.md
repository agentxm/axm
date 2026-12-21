---
type: requirement-spec
id: cli_update_bundled-source-routes-to-recovery
verification:
  - name: "Platform checks in bundled-source-routes-to-recovery.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/bundled-source-routes-to-recovery.test.ts
---

# Targeted update routes bundled source to its converging recovery

## Statement

When a targeted update names an extension whose source is bundled with the AXM executable, the update shall be blocked in preview and apply as a policy exclusion naming the bundled source, without contacting any Registry or changing workspace state, and the blocked outcome shall carry the bundled source as the fact a recovery route is offered for.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/bundled-source-routes-to-recovery`.

- [`apps/cli/src/root/update/blocker-suggestions.test.ts`](../../../../apps/cli/src/root/update/blocker-suggestions.test.ts)
- Supersedes `cli/update/machine-result-names-bundled-source-blocker`.

## Evidence

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
