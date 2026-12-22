---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/native-imports-preserve-content-and-source.requirement.spec.md#native-imports-create-workspace-extensions-without-changing-original-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native imports create workspace extensions without changing original content

## Statement

When a person imports native Skill or Subagent content, AXM shall preserve the original source and its instructions while creating the requested workspace extension. A new Subagent shall preserve the complete native definition and native identity and start disabled unless activation is requested. Existing Skill activation shall be preserved. A managed source or mismatched target type shall be refused.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/native-imports-preserve-content-and-source`.

- [`packages/core/workspace-features/src/authoring/import-native-extension-directory.test.ts`](<../../packages/core/workspace-features/src/authoring/import-native-extension-directory.test.ts>)

- [`apps/cli/src/root/import/command.ts`](<../../apps/cli/src/root/import/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Preservation and activation are decisions of the import use case over real files: a temporary project workspace shows the native source byte-identical, the converted package's instructions intact, and the projection present exactly when the import ends up enabled.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.

## Verification

- [Acceptance platform checks in native-imports-preserve-content-and-source.test.ts](<../../packages/core/workspace-features/src/authoring/native-imports-preserve-content-and-source.test.ts>)
- [Additional process checks in workspace-authoring-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/native-imports-preserve-content-and-source.requirement.spec.md#native-imports-create-workspace-extensions-without-changing-original-content>)
