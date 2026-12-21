---
type: requirement-spec
id: workspace_locations_native-insertions-retire-only-proven-containers
verification:
  - name: "Platform checks in native-insertions-retire-only-proven-containers.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/projection/native-insertions-retire-only-proven-containers.test.ts
---

# Native insertion receipts preserve exact baselines and expire on foreign changes

## Statement

AXM shall distinguish an absent native container from a preexisting empty one, restore eligible insertion baselines only under continuous identity and digest proof, and retire only proven created containers and empty unchanged ancestors.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/native-insertions-retire-only-proven-containers`.

## Evidence

Platform checks using example (per-change).

Real native files and replacement identities exercise the live authority and persisted receipts.
