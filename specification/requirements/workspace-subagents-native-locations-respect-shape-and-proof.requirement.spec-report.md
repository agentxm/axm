---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/subagents/native-locations-respect-shape-and-proof.requirement.spec.md#subagent-output-follows-resolved-native-shape-and-its-declarations-planned-path"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Subagent output follows resolved native shape and its declaration's planned path

## Statement

AXM shall place Subagent files under their resolved catalog directory without ownership text, preserve selected native configuration without inventing tool mappings or execution-policy defaults, judge currency by an input-only generation that every reader of one physical file shares and that dormant implementation edits do not change, record an unrecorded file whose bytes equal the render, refuse an unrecorded differing file unless replacement is explicitly requested, replace a recorded file when its inputs change even after a hand edit, and report native writing unsupported when a file or keyed surface has no verified representation rather than treating a filename as a directory or a slug as ownership.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `workspace/subagents/native-locations-respect-shape-and-proof`.

## Evidence

Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.

Platform checks using example (per-change).

Production Subagent location observation reads native files and aliases in temporary directories; it does not establish native agent runtime availability.

## Verification

- [Acceptance platform checks in native-subagent-locations.test.ts](<../../packages/core/workspace-kernel/src/projection/subagents/native-subagent-locations.test.ts>)
- [Additional platform checks in workspace-mutation.windows.e2e.test.ts](<../../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts>)

---

[View source](<../../specs/requirements/workspace/subagents/native-locations-respect-shape-and-proof.requirement.spec.md#subagent-output-follows-resolved-native-shape-and-its-declarations-planned-path>)
