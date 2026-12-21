---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/creation-refuses-existing-content.requirement.spec.md#creation-refuses-existing-declarations-and-authored-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creation refuses existing declarations and authored content

## Statement

When a new-extension command targets a name that is already configured or an authoring directory that already contains content, AXM shall refuse creation without replacing existing files or workspace declarations.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/creation-refuses-existing-content`.

- [`packages/core/workspace-features/src/authoring/create-preflight.ts`](<../../packages/core/workspace-features/src/authoring/create-preflight.ts>)

- [`packages/core/workspace-features/src/authoring/create/create-extension.ts`](<../../packages/core/workspace-features/src/authoring/create/create-extension.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

The create-only refusal is settled by the creation use case before its transaction opens, so a real project directory shows the typed refusal for every type and a byte-identical tree.

## Verification

- [Platform checks in creation-refuses-existing-content.test.ts](<../../packages/core/workspace-features/src/authoring/creation-refuses-existing-content.test.ts>)

---

[View source](<../../specs/requirements/cli/creation-refuses-existing-content.requirement.spec.md#creation-refuses-existing-declarations-and-authored-content>)
