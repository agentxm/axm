---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/native-locations/resolves-declared-scope-and-captured-inputs.requirement.spec.md#native-readers-resolve-only-explicit-scoped-locations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native readers resolve only explicit scoped locations

## Statement

AXM shall resolve native reader declarations independently of writer support, use the selected captured root for each scope, leave missing user locations unverified, and share captured directory overrides between writers and readers without asserting native runtime availability.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/native-locations/resolves-declared-scope-and-captured-inputs`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in scoped-native-readers.test.ts](<../../packages/core/workspace-kernel/src/agent-adapters/agents/scoped-native-readers.test.ts>)

---

[View source](<../../specs/requirements/workspace/native-locations/resolves-declared-scope-and-captured-inputs.requirement.spec.md#native-readers-resolve-only-explicit-scoped-locations>)
