---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/agent-outcomes/reference-native-units-by-address.requirement.spec.md#agent-output-statuses-reference-native-units-by-scope-and-structured-address"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Agent output statuses reference native units by scope and structured address

## Statement

An agent output status that refers to native ownership units shall identify each unit through a collection of references containing its project or user scope and structured entry, file, key-path, or region address, preserving selector boundaries without requiring a second JSON parse.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/agent-outcomes/reference-native-units-by-address`.

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in agent-outcomes-reference-native-units-by-address.test.ts](<../../packages/core/workspace-kernel/src/operations/agent-outcomes-reference-native-units-by-address.test.ts>)

---

[View source](<../../specs/requirements/workspace/agent-outcomes/reference-native-units-by-address.requirement.spec.md#agent-output-statuses-reference-native-units-by-scope-and-structured-address>)
