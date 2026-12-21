---
type: requirement-spec
id: workspace_locations_container-receipts-require-continuous-identity
verification:
  - name: "Acceptance platform checks in container-receipts-require-continuous-identity.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/locations/container-receipts-require-continuous-identity.test.ts
  - name: "Additional process checks in native-round-trip.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/native-round-trip.e2e.test.ts
---

# Container cleanup receipts require continuing identity and bounded syntax evidence

## Statement

AXM shall use a container receipt for cleanup only while its workspace, parents, entry, and aliases retain the captured identities, and shall store structural inverses without unrelated config content and apply them only to the matching postimage.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/container-receipts-require-continuous-identity`.

## Evidence

Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.

Platform checks using example (per-change).

Temporary files expose real replacement identities and receipt store behavior; digest witnesses exercise exact byte inverses.
