---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/preview-resolves-inputs-without-prompts.requirement.spec.md#an-initialization-preview-resolves-every-input-it-would-otherwise-ask-about-and-says-how"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An initialization preview resolves every input it would otherwise ask about, and says how

## Statement

When axm init runs in preview mode, it shall resolve evidence-backed inputs and disclose when an agent choice is still required among the inputs an interactive run would ask about — the coding agents to configure and the instruction source to use — without raising a prompt, shall present the same candidate whether or not the request preapproved it, and shall name how each default was chosen. Project membership shall default only from project evidence; workstation evidence shall remain unselected suggestions, while user scope may select workstation evidence. The candidate report shall exclude undetected, unselected catalog entries. An explicit instruction source or off choice shall bypass its questions and agree between preview and apply.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/preview-resolves-inputs-without-prompts`.

- [`cli/setup/preview-is-pure`](<cli-setup-preview-is-pure.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.

## Verification

- [Platform checks in preview-resolves-inputs-without-prompts.test.ts](<../../packages/core/workspace-features/src/configuration/setup/preview-resolves-inputs-without-prompts.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/preview-resolves-inputs-without-prompts.requirement.spec.md#an-initialization-preview-resolves-every-input-it-would-otherwise-ask-about-and-says-how>)
