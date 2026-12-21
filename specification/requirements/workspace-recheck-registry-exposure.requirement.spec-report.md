---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/recheck-registry-exposure.requirement.spec.md#registry-exposure-requires-current-exact-content-eligibility"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Registry exposure requires current exact content eligibility

## Statement

AXM shall check current exact Registry publisher, integrity and content eligibility before acquiring or exposing Registry content, including retained contributors, repeat the check after confirmation and outside the transition lock after contention, reuse a verified extraction for the same exact authorized package in one operation, and refuse each affected semantic closure while preserving independent work and operations that acquire or expose no Registry content.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/recheck-registry-exposure`.

## Evidence

Process checks using example (per-change).

The real candidate pipeline, Registry client, filesystem cache and archive extraction execute over a temporary workspace and controlled HTTP port. A separate process holds the production transition lock during revocation or source mutation. Request ordering, lock ownership and closure outcomes are observed; deployed Registry policy and compiled CLI behavior remain separate evidence.

A compiled CLI restores ten exact identities from its real warm archive cache. The independent HTTP Registry journal records batch membership and every wire request; the controlled server does not establish deployed policy behavior.

## Verification

- [Acceptance process checks in rechecks-registry-exposure.test.ts](<../../packages/core/workspace-kernel/src/planning/plan/rechecks-registry-exposure.test.ts>)
- [Additional process checks in warm-restore-admission.e2e.test.ts](<../../apps/cli-e2e/src/warm-restore-admission.e2e.test.ts>)

---

[View source](<../../specs/requirements/workspace/recheck-registry-exposure.requirement.spec.md#registry-exposure-requires-current-exact-content-eligibility>)
