---
type: requirement-spec
id: cli_setup_preview-resolves-inputs-without-prompts
verification:
  - name: "Platform checks in preview-resolves-inputs-without-prompts.test.ts"
    source: ../../../../packages/core/workspace-features/src/configuration/setup/preview-resolves-inputs-without-prompts.test.ts
---

# An initialization preview resolves every input it would otherwise ask about, and says how

## Statement

When axm init runs in preview mode, it shall resolve evidence-backed inputs and disclose when an agent choice is still required among the inputs an interactive run would ask about — the coding agents to configure and the instruction source to use — without raising a prompt, shall present the same candidate whether or not the request preapproved it, and shall name how each default was chosen. Project membership shall default only from project evidence; workstation evidence shall remain unselected suggestions, while user scope may select workstation evidence. The candidate report shall exclude undetected, unselected catalog entries. An explicit instruction source or off choice shall bypass its questions and agree between preview and apply.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/preview-resolves-inputs-without-prompts`.

- [`cli/setup/preview-is-pure`](preview-is-pure.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
