---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/legacy-index-preview-is-conditional.requirement.spec.md#verbose-updates-can-suggest-a-scoped-preview-of-a-modern-skill-index"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Verbose updates can suggest a scoped preview of a modern skill index

## Statement

Only after update successfully checks a directly installed, unaliased skill at an unambiguous public legacy index shall verbose human output show the file count and suggest a conditional skills install preview of that entry at the same origin's standard modern index, preserving the workspace scope, explicit directory, ordinary update action and machine output without probing or selecting the alternative.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/legacy-index-preview-is-conditional`.

- [`cli/install/source-switches-are-previewed-and-atomic`](<cli-install-source-switches-are-previewed-and-atomic.requirement.spec-report.md>)

## Evidence

Platform checks using decision-table, example (per-change).

The real install and update handlers and human and machine renderers operate in isolated native workspaces over an observed HTTP transport.

## Verification

- [Platform checks in legacy-index-preview-is-conditional.test.ts](<../../apps/cli/src/root/update/legacy-index-preview-is-conditional.test.ts>)

---

[View source](<../../specs/requirements/cli/update/legacy-index-preview-is-conditional.requirement.spec.md#verbose-updates-can-suggest-a-scoped-preview-of-a-modern-skill-index>)
