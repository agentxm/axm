---
type: requirement-spec
id: cli_update_preview-is-pure
verification:
  - name: "Platform checks in preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/update/preview-is-pure.test.ts
---

# Update preview describes the advance without changing any state

## Statement

When update runs in preview mode against a configured extension of any type whose source offers a newer version the recorded intent allows, it shall report the advance it would apply with a previewed outcome and shall not change settings, the lockfile, canonical content, or agent projections; when the selection names nothing the workspace has configured, it shall report that and change nothing; and when the source cannot supply the advance, it shall report the problem and still change nothing.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/update/preview-is-pure`.

- [`cli/update/advances-resolution-within-intent`](advances-resolution-within-intent.requirement.spec.md)
- Supersedes `cli/hooks/update/preview-is-pure`.

- Supersedes `cli/knowledge/update/preview-is-pure`.
- Supersedes `cli/mcps/update/preview-is-pure`.
- Supersedes `cli/packs/update/preview-is-pure`.
- Supersedes `cli/rules/update/preview-is-pure`.
- Supersedes `cli/skills/update/preview-is-pure`.
- Supersedes `cli/subagents/update/preview-is-pure`.

## Evidence

Platform checks using example, decision-table (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
