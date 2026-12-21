---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/interruption-preserves-authority-and-reports-recovery.requirement.spec.md#an-interrupted-workspace-change-leaves-authoritative-files-whole-and-names-a-way-back"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An interrupted workspace change leaves authoritative files whole and names a way back

## Statement

When a workspace change is interrupted, AXM shall leave every authoritative file either wholly as it was or wholly as committed, shall keep closures that had settled committed and restore closures in flight when it can, and shall report the interruption with each unit's disposition and a recovery route, without promising to finish, resume, or roll back the interrupted request.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/interruption-preserves-authority-and-reports-recovery`.

- [`cli/mutations-are-closure-atomic`](<cli-mutations-are-closure-atomic.requirement.spec-report.md>)

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

- [`docs/architecture/decisions/closure-atomicity-and-recovery.md`](<../../docs/architecture/decisions/closure-atomicity-and-recovery.md>)

## Evidence

A real CLI publisher waits on a native lock owned by the live test process. SIGINT must exit after cleaning only the waiting publisher's staged state, preserve the owner's bytes and existing publication, and permit a later invocation after release.

Delivers a real signal to the built binary mid-read, so the stderr termination event with its declared code and the signal exit code are observed from outside the process rather than derived in memory.

Process checks using example (per-change).

Signal delivery, atomic replacement, and lock reclamation are process and filesystem facts an in-memory port cannot establish.

## Verification

- [Acceptance process checks in interruption-preserves-authority-and-reports-recovery.e2e.test.ts](<../../apps/cli-e2e/src/interruption-preserves-authority-and-reports-recovery.e2e.test.ts>)
- [Additional process checks in signal-interruption.e2e.test.ts](<../../apps/cli-e2e/src/signal-interruption.e2e.test.ts>)
- [Additional process checks in publication-lock-interruption.e2e.test.ts](<../../apps/cli-e2e/src/publication-lock-interruption.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/interruption-preserves-authority-and-reports-recovery.requirement.spec.md#an-interrupted-workspace-change-leaves-authoritative-files-whole-and-names-a-way-back>)
