---
type: requirement-spec
id: cli_install_source-switches-are-previewed-and-atomic
verification:
  - name: "Platform checks in source-switches-are-previewed-and-atomic.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/source-switches-are-previewed-and-atomic.test.ts
---

# Installing an accepted identity from another authority is an approved source switch

## Statement

When install resolves an accepted identity from another source authority, including a different HTTP index, it shall preview content equivalence at the published archive boundary, dependency and projection effects and Registry guarantees gained or lost, refuse comparison without original inherited file-selection context, refuse replacement of locally modified content, require interactive approval before atomically switching in either direction, preserve desired-state fields and restore the prior package, projections, settings and lock on publication failure.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/source-switches-are-previewed-and-atomic`.

- [`cli/install/preview-is-pure`](preview-is-pure.requirement.spec.md)

- [`cli/publisher-changes-require-interactive-approval`](../publisher-changes-require-interactive-approval.requirement.spec.md)

## Evidence

Platform checks using example, state-transition (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
