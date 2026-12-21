---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/compatibility-result-names-reason-and-recovery.requirement.spec.md#the-machine-lint-result-names-the-official-skills-compatibility-reason-and-recovery"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The machine lint result names the official skill's compatibility reason and recovery

## Statement

When lint runs in machine output mode, the result shall carry a compatibility result only when the workspace declares the official AXM skill and its desired and accepted state select a package to assess, and that result shall describe that selected package: its source and version, the reason it is incompatible, and the recovery action for its source authority with its next command, or no action when it is compatible. When settings or accepted state prevent selecting a package, the result shall carry no compatibility result, the workspace shall remain declared, and the canonical-state finding shall name the cause. A missing bundled AXM skill shall produce one compatibility finding without a duplicate authored-package error.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/compatibility-result-names-reason-and-recovery`.

- [`cli/lint/declared-official-skill-must-be-compatible`](<cli-lint-declared-official-skill-must-be-compatible.requirement.spec-report.md>)
- Supersedes `cli/lint/official-skill-findings-follow-declared-intent`.

## Evidence

Platform checks using decision-table (per-change).

The compatibility block is a field of the feature's own machine document, decided from the workspace's declaration and canonical package; the envelope that carries it is the CLI's concern, not this rule's.

## Open questions

The reason code reported for the authored and unreadable official-skill states is not pinned by the decision table, while every other error state pins one.

## Verification

- [Platform checks in compatibility-result-names-reason-and-recovery.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/compatibility-result-names-reason-and-recovery.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/compatibility-result-names-reason-and-recovery.requirement.spec.md#the-machine-lint-result-names-the-official-skills-compatibility-reason-and-recovery>)
