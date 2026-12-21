---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/visibility/set/uses-explicit-intent-and-observed-revision.requirement.spec.md#explicit-visibility-changes-carry-operator-intent-and-the-observed-revision"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Explicit visibility changes carry operator intent and the observed revision

## Statement

The visibility set command shall require established Registry visibility, submit the requested value as operator intent conditional on the observed revision, and report the acknowledged change without silently replacing a rejected precondition.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/visibility/set/uses-explicit-intent-and-observed-revision`.

- [`apps/cli/src/root/visibility/handler.ts`](<../../apps/cli/src/root/visibility/handler.ts>)

- `AgentXM Registry API 0.1.0`

## Evidence

Memory checks using example, contract (per-change).

The explicit setter receives a recorded Registry HTTP port. Its environment contains no workspace location, readers or transaction authority.

## Verification

- [Memory checks in set-uses-explicit-intent-and-observed-revision.test.ts](<../../packages/core/workspace-features/src/publishing/visibility/set-uses-explicit-intent-and-observed-revision.test.ts>)

---

[View source](<../../specs/requirements/cli/visibility/set/uses-explicit-intent-and-observed-revision.requirement.spec.md#explicit-visibility-changes-carry-operator-intent-and-the-observed-revision>)
