---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publisher-changes-require-interactive-approval.requirement.spec.md#accepting-a-registry-extension-from-a-different-publisher-needs-a-persons-approval"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Accepting a Registry extension from a different publisher needs a person's approval

## Statement

When an apply would replace an accepted Registry binding with one published under a different publisher for the same extension, every route that can make that acceptance shall report the change in preview without changing anything, shall stop as approval required naming interactive approval when no prompt can open, and shall record the new binding only after a person approves it at a prompt; an acceptance under the same publisher, or a first acceptance, shall not be treated as such a change.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `cli/publisher-changes-require-interactive-approval`.

- [`cli/update/preview-is-pure`](<cli-update-preview-is-pure.requirement.spec-report.md>)

- [`cli/install/preview-is-pure`](<cli-install-preview-is-pure.requirement.spec-report.md>)

- `cli/skills/update/preview-is-pure`

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Verification

- [Platform checks in publisher-changes-require-interactive-approval.test.ts](<../../packages/core/workspace-features/src/lifecycle/publisher-changes-require-interactive-approval.test.ts>)

---

[View source](<../../specs/requirements/cli/publisher-changes-require-interactive-approval.requirement.spec.md#accepting-a-registry-extension-from-a-different-publisher-needs-a-persons-approval>)
