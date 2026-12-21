---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/locations/native-insertions-retire-only-proven-containers.requirement.spec.md#native-insertion-receipts-preserve-exact-baselines-and-expire-on-foreign-changes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native insertion receipts preserve exact baselines and expire on foreign changes

## Statement

AXM shall distinguish an absent native container from a preexisting empty one, restore eligible insertion baselines only under continuous identity and digest proof, and retire only proven created containers and empty unchanged ancestors.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Several logical locations can resolve to the same physical path. A mistaken location can change another owner’s files.

### Origin

Established as `workspace/locations/native-insertions-retire-only-proven-containers`.

## Evidence

Platform checks using example (per-change).

Real native files and replacement identities exercise the live authority and persisted receipts.

## Verification

- [Platform checks in native-insertions-retire-only-proven-containers.test.ts](<../../packages/core/workspace-kernel/src/projection/native-insertions-retire-only-proven-containers.test.ts>)

---

[View source](<../../specs/requirements/workspace/locations/native-insertions-retire-only-proven-containers.requirement.spec.md#native-insertion-receipts-preserve-exact-baselines-and-expire-on-foreign-changes>)
