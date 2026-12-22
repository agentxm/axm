---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/subagents/import/preserves-native-implementation-authority.requirement.spec.md#native-subagent-imports-preserve-source-identity-and-authored-slot-ownership"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native subagent imports preserve source identity and authored slot ownership

## Statement

Subagent import shall require an explicit source runtime unless native location unambiguously identifies it, refuse contradictory runtime selection, and preserve complete native bytes and native identity. An import into an existing workspace-authored subagent shall fill only an empty runtime slot, preserving version, core, other implementations, and activation unless --enable is requested. It shall refuse acquired or undeclared existing targets, occupied slots, sources or targets changed after preparation, and enabled imports with configured agents but no compatible target, without changing workspace state. Disabled imports shall remain available without a compatible configured target.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/subagents/import/preserves-native-implementation-authority`.

- [`cli/native-imports-preserve-content-and-source`](<cli-native-imports-preserve-content-and-source.requirement.spec-report.md>)

## Evidence

Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.

Platform checks using example, decision-table (per-change).

Real temporary source and workspace files observe byte preservation, slot ownership, activation and stale preparation refusals through the authoring use case.

## Verification

- [Acceptance platform checks in native-implementation-import.test.ts](<../../packages/core/workspace-features/src/authoring/import/subagents/native-implementation-import.test.ts>)
- [Additional platform checks in workspace-mutation.windows.e2e.test.ts](<../../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/subagents/import/preserves-native-implementation-authority.requirement.spec.md#native-subagent-imports-preserve-source-identity-and-authored-slot-ownership>)
