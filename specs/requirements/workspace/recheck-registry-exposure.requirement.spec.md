---
type: requirement-spec
id: workspace_recheck-registry-exposure
verification:
  - name: "Acceptance process checks in rechecks-registry-exposure.test.ts"
    source: ../../../packages/core/workspace-kernel/src/planning/plan/rechecks-registry-exposure.test.ts
  - name: "Additional process checks in warm-restore-admission.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/warm-restore-admission.e2e.test.ts
---

# Registry exposure requires current exact content eligibility

## Statement

AXM shall check current exact Registry publisher, integrity and content eligibility before acquiring or exposing Registry content, including retained contributors, repeat the check after confirmation and outside the transition lock after contention, reuse a verified extraction for the same exact authorized package in one operation, and refuse each affected semantic closure while preserving independent work and operations that acquire or expose no Registry content.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/recheck-registry-exposure`.

## Evidence

Process checks using example (per-change).

The real candidate pipeline, Registry client, filesystem cache and archive extraction execute over a temporary workspace and controlled HTTP port. A separate process holds the production transition lock during revocation or source mutation. Request ordering, lock ownership and closure outcomes are observed; deployed Registry policy and compiled CLI behavior remain separate evidence.

A compiled CLI restores ten exact identities from its real warm archive cache. The independent HTTP Registry journal records batch membership and every wire request; the controlled server does not establish deployed policy behavior.
