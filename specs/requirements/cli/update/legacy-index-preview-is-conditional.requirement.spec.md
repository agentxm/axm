---
type: requirement-spec
id: cli_update_legacy-index-preview-is-conditional
verification:
  - name: "Platform checks in legacy-index-preview-is-conditional.test.ts"
    source: ../../../../apps/cli/src/root/update/legacy-index-preview-is-conditional.test.ts
---

# Verbose updates can suggest a scoped preview of a modern skill index

## Statement

Only after update successfully checks a directly installed, unaliased skill at an unambiguous public legacy index shall verbose human output show the file count and suggest a conditional skills install preview of that entry at the same origin's standard modern index, preserving the workspace scope, explicit directory, ordinary update action and machine output without probing or selecting the alternative.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/legacy-index-preview-is-conditional`.

- [`cli/install/source-switches-are-previewed-and-atomic`](../install/source-switches-are-previewed-and-atomic.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

The real install and update handlers and human and machine renderers operate in isolated native workspaces over an observed HTTP transport.
