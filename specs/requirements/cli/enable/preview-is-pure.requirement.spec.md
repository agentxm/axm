---
type: requirement-spec
id: cli_enable_preview-is-pure
verification:
  - name: "Acceptance platform checks in enable-preview-is-pure.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/activation/enable-preview-is-pure.test.ts
  - name: "Additional process checks in root-activation.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/root-activation.e2e.test.ts
---

# Enable preview describes the activation without changing any state

## Statement

When enable runs in preview mode against a workspace entry of any managed type — skill, subagent, MCP connection, rule, hook extension, Knowledge bundle, or Pack — it shall not change settings, the lockfile, canonical content, agent projections, or any other workspace state; it shall report the activation it would apply with a previewed outcome when the entry is disabled, report the request as unchanged when the entry is already enabled, and, when the workspace holds no such entry, refuse the request for a skill, subagent, Knowledge bundle, or Pack and report it as unchanged for an MCP connection, rule, or hook extension.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/enable/preview-is-pure`.

- [`cli/activation-follows-desired-state`](../activation-follows-desired-state.requirement.spec.md)
- Supersedes `cli/hooks/enable/preview-is-pure`.

- Supersedes `cli/knowledge/enable/preview-is-pure`.
- Supersedes `cli/mcps/enable/preview-is-pure`.
- Supersedes `cli/packs/enable/preview-is-pure`.
- Supersedes `cli/rules/enable/preview-is-pure`.
- Supersedes `cli/skills/enable/preview-is-pure`.
- Supersedes `cli/subagents/enable/preview-is-pure`.

## Evidence

Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Open questions

Whether an unconfigured target should refuse for every type, or settle as unchanged for every type, is undecided; the policy is split today and the example table records the split as it stands.
