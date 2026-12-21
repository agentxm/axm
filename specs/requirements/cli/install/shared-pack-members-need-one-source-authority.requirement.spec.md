---
type: requirement-spec
id: cli_install_shared-pack-members-need-one-source-authority
verification:
  - name: "Process checks in shared-pack-members-need-one-source-authority.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/packs/shared-pack-members-need-one-source-authority.test.ts
---

# Shared Pack members come from one source authority

## Statement

When install resolves a Pack that declares a member another installed Pack already holds, it shall accept the Pack when both inherit the member from one source view — the same Registry endpoint however a configured alias spells it, the same Git repository, ref, and subdirectory, or the same local directory — and shall refuse it without changing the workspace, naming every conflicting declaration, when the authorities differ, including the same member name from a different Registry endpoint. A shared member shall remain while any direct or Pack route requires it and retire only after the final route is removed.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/shared-pack-members-need-one-source-authority`.

- [`cli/install/pack-source-switches-are-member-diffed`](pack-source-switches-are-member-diffed.requirement.spec.md)

## Evidence

Process checks using example (per-change).

Each Pack is installed through the production install use case from a real local directory or a Git repository served by a throwaway daemon, so the held authority is read back from the lock the earlier install recorded rather than from an in-memory graph.
