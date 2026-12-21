---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/source-switches-are-previewed-and-atomic.requirement.spec.md#installing-an-accepted-identity-from-another-authority-is-an-approved-source-switch"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Installing an accepted identity from another authority is an approved source switch

## Statement

When install resolves an accepted identity from another source authority, including a different HTTP index, it shall preview content equivalence at the published archive boundary, dependency and projection effects and Registry guarantees gained or lost, refuse comparison without original inherited file-selection context, refuse replacement of locally modified content, require interactive approval before atomically switching in either direction, preserve desired-state fields and restore the prior package, projections, settings and lock on publication failure.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/source-switches-are-previewed-and-atomic`.

- [`cli/install/preview-is-pure`](<cli-install-preview-is-pure.requirement.spec-report.md>)

- [`cli/publisher-changes-require-interactive-approval`](<cli-publisher-changes-require-interactive-approval.requirement.spec-report.md>)

## Evidence

Platform checks using example, state-transition (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in source-switches-are-previewed-and-atomic.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/source-switches-are-previewed-and-atomic.test.ts>)

---

[View source](<../../specs/requirements/cli/install/source-switches-are-previewed-and-atomic.requirement.spec.md#installing-an-accepted-identity-from-another-authority-is-an-approved-source-switch>)
