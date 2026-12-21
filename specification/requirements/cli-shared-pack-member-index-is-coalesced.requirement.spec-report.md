---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/shared-pack-member-index-is-coalesced.requirement.spec.md#configured-packs-share-one-member-index-read-and-materialization"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Configured packs share one member index read and materialization

## Statement

When two configured Packs depend on the same Registry member and require resolution, AXM shall resolve both Pack indexes in one batch, read the shared member's metadata once during planning, retain both Packs' constraints, and acquire the selected member archive once for the workspace transition; a repeated sync shall reuse their satisfying accepted choices without resolving them again.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/shared-pack-member-index-is-coalesced`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Process checks using example (per-change).

The real CLI process and controlled HTTP Registry hold one Pack metadata item while observing the other Pack in the same batch and counting shared member metadata and archive requests.

## Verification

- [Process checks in shared-pack-index-is-coalesced.e2e.test.ts](<../../apps/cli-e2e/src/shared-pack-index-is-coalesced.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/shared-pack-member-index-is-coalesced.requirement.spec.md#configured-packs-share-one-member-index-read-and-materialization>)
