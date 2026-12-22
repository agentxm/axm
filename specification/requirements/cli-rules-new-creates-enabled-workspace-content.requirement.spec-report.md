---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/rules/new/creates-enabled-workspace-content.requirement.spec.md#creating-a-rule-records-editable-workspace-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creating a rule records editable workspace content

## Statement

When a person creates a rule, AXM shall create its manifest and starter body in the workspace authoring directory, carry the requested title into both, register it as enabled workspace-authored content, and project it into the shared instruction surface agents read.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/rules/new/creates-enabled-workspace-content`.

- [`packages/core/workspace-features/src/authoring/create/scaffolds/rule.ts`](<../../packages/core/workspace-features/src/authoring/create/scaffolds/rule.ts>)

## Evidence

Platform checks using example (per-change).

The manifest, the body, the declaration, and the instruction projection are all written by the creation use case over the workspace-state services; a real project directory observes each one.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.

## Verification

- [Acceptance platform checks in creates-enabled-workspace-content.test.ts](<../../packages/core/workspace-features/src/authoring/create/instructions/creates-enabled-workspace-content.test.ts>)
- [Additional process checks in workspace-authoring-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/rules/new/creates-enabled-workspace-content.requirement.spec.md#creating-a-rule-records-editable-workspace-content>)
