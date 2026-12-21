---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry-client/operation-scratch-is-bounded.requirement.spec.md#source-acquisitions-share-an-operation-scratch-limit"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Source acquisitions share an operation scratch limit

## Statement

AXM shall reserve finite scratch capacity before source acquisition, wait when unsettled reservations can release capacity, refuse retained over-capacity work with a typed resource failure, release unused capacity after measuring the acquired tree, and release retained capacity when its resource scope closes.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `registry-client/operation-scratch-is-bounded`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Platform checks using boundary-value, example (per-change).

Controlled child scopes and small capacities make admission, refinement, refusal, and release observable without allocating large files.

## Verification

- [Platform checks in operation-scratch-is-bounded.test.ts](<../../packages/core/workspace-kernel/src/acquisition/operation-scratch-is-bounded.test.ts>)

---

[View source](<../../specs/requirements/registry-client/operation-scratch-is-bounded.requirement.spec.md#source-acquisitions-share-an-operation-scratch-limit>)
