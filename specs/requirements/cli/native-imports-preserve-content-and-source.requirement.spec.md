---
type: requirement-spec
id: cli_native-imports-preserve-content-and-source
verification:
  - name: "Acceptance platform checks in native-imports-preserve-content-and-source.test.ts"
    source: ../../../packages/core/workspace-features/src/authoring/native-imports-preserve-content-and-source.test.ts
  - name: "Additional process checks in workspace-authoring-observations.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts
---

# Native imports create workspace extensions without changing original content

## Statement

When a person imports native Skill or Subagent content, AXM shall preserve the original source and its instructions while creating the requested workspace extension. A new Subagent shall preserve the complete native definition and native identity and start disabled unless activation is requested. Existing Skill activation shall be preserved. A managed source or mismatched target type shall be refused.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/native-imports-preserve-content-and-source`.

- [`packages/core/workspace-features/src/authoring/import-native-extension-directory.test.ts`](../../../packages/core/workspace-features/src/authoring/import-native-extension-directory.test.ts)

- [`apps/cli/src/root/import/command.ts`](../../../apps/cli/src/root/import/command.ts)

## Evidence

Platform checks using example, decision-table (per-change).

Preservation and activation are decisions of the import use case over real files: a temporary project workspace shows the native source byte-identical, the converted package's instructions intact, and the projection present exactly when the import ends up enabled.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.
