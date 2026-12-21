---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/preview-is-pure.requirement.spec.md#update-preview-describes-the-advance-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update preview describes the advance without changing any state

## Statement

When update runs in preview mode against a configured extension of any type whose source offers a newer version the recorded intent allows, it shall report the advance it would apply with a previewed outcome and shall not change settings, the lockfile, canonical content, or agent projections; when the selection names nothing the workspace has configured, it shall report that and change nothing; and when the source cannot supply the advance, it shall report the problem and still change nothing.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/update/preview-is-pure`.

- [`cli/update/advances-resolution-within-intent`](<cli-update-advances-resolution-within-intent.requirement.spec-report.md>)
- Supersedes `cli/hooks/update/preview-is-pure`.

- Supersedes `cli/knowledge/update/preview-is-pure`.
- Supersedes `cli/mcps/update/preview-is-pure`.
- Supersedes `cli/packs/update/preview-is-pure`.
- Supersedes `cli/rules/update/preview-is-pure`.
- Supersedes `cli/skills/update/preview-is-pure`.
- Supersedes `cli/subagents/update/preview-is-pure`.

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in preview-is-pure.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/preview-is-pure.test.ts>)

---

[View source](<../../specs/requirements/cli/update/preview-is-pure.requirement.spec.md#update-preview-describes-the-advance-without-changing-any-state>)
