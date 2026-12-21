---
type: requirement-spec
id: cli_subagents_new_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/create/subagents/preview-is-pure.test.ts
---

# Subagent creation preview describes the scaffold without creating any state

## Statement

When subagent creation is previewed for an owner the workspace authors, it shall report the manifest, content, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent projections; a previewed creation the workspace refuses shall likewise change nothing.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../../axm.system.spec.md#safe-repetition)
- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/subagents/new/preview-is-pure`.

- [`cli/subagents/new/scaffolds-for-every-configured-agent`](scaffolds-for-every-configured-agent.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
