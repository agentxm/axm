---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/hooks/native-writes-preserve-scoped-authority.requirement.spec.md#native-hook-declarations-select-canonical-script-registrations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native Hook declarations select canonical script registrations

## Statement

AXM shall replace only command registrations whose parsed runtime script belongs to the declared canonical Hook package in the selected scope, shall preserve unrelated registrations and their ordering and untouched bytes, and shall refuse escaping aliases, overlapping declarations, or a whole-file grammar conflict before writing native configuration.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/hooks/native-writes-preserve-scoped-authority`.

- [`cli/install/preserves-unrelated-and-unowned-state`](<cli-install-preserves-unrelated-and-unowned-state.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Real temporary files and aliases distinguish physical native writes from lexical declarations.

## Verification

- [Platform checks in native-hook-writes-preserve-authority.test.ts](<../../packages/core/workspace-kernel/src/projection/hooks/native-hook-writes-preserve-authority.test.ts>)

---

[View source](<../../specs/requirements/workspace/hooks/native-writes-preserve-scoped-authority.requirement.spec.md#native-hook-declarations-select-canonical-script-registrations>)
