---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/creation-uses-configured-workspace-ownership.requirement.spec.md#creation-uses-the-configured-workspace-owner"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creation uses the configured workspace owner

## Statement

When a person creates an extension, AXM shall use the owner configured in the selected workspace scope, accept an explicitly requested owner with or without its leading @, record an explicitly requested owner as that scope's owner when it configures none, and refuse creation before changing workspace content when no owner is configured and none is requested or when the requested owner differs from the configured one; every applied creation leaves the scope's configured owner equal to the created extension's owner, and a previewed creation records none.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/creation-uses-configured-workspace-ownership`.

- [`packages/core/workspace-features/src/authoring/create/authoring-owner.ts`](<../../packages/core/workspace-features/src/authoring/create/authoring-owner.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Ownership is one decision the authoring feature makes over the selected scope's settings, so each row is observable in a real project directory: the owner the manifest carries, the owner the settings record, and the byte-identical tree a refusal leaves behind.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.

## Verification

- [Acceptance platform checks in creation-uses-configured-workspace-ownership.test.ts](<../../packages/core/workspace-features/src/authoring/creation-uses-configured-workspace-ownership.test.ts>)
- [Additional process checks in workspace-authoring-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/creation-uses-configured-workspace-ownership.requirement.spec.md#creation-uses-the-configured-workspace-owner>)
