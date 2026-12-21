---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/skills/handoff/preview-is-pure.requirement.spec.md#handoff-preview-preserves-both-managers-authority"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Handoff preview preserves both managers' authority

## Statement

Skills handoff preview shall describe the selected transfer without creating AXM settings or changing the former manager lock or native payload; applying the same explicit selection shall transfer management while preserving unrelated records.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/skills/handoff/preview-is-pure`.

- [`cli/skills/handoff-preserves-selected-ownership`](<cli-skills-handoff-preserves-selected-ownership.requirement.spec-report.md>)

## Evidence

Process checks using example, decision-table (per-change).

The shipped CLI owns selecting the manager's default scope, first-use workspace state, preview mode, and the subsequent apply invocation.

## Verification

- [Process checks in handoff-preview-is-pure.e2e.test.ts](<../../apps/cli-e2e/src/handoff-preview-is-pure.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/skills/handoff/preview-is-pure.requirement.spec.md#handoff-preview-preserves-both-managers-authority>)
