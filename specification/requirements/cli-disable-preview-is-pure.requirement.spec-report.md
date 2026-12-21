---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/disable/preview-is-pure.requirement.spec.md#disable-preview-describes-the-deactivation-without-changing-any-state"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Disable preview describes the deactivation without changing any state

## Statement

Disable shall withdraw existing outputs without requiring ReleaseAgePosture or evaluating release-age policy. When disable runs in preview mode against a workspace entry of any managed type — skill, subagent, MCP connection, rule, hook extension, Knowledge bundle, or Pack — it shall not change settings, the lockfile, canonical content, agent projections, or any other workspace state; it shall report the deactivation it would apply with a previewed outcome when the entry is enabled, report the request as unchanged when the entry is already disabled, and, when the workspace holds no such entry, refuse the request for a skill, subagent, Knowledge bundle, or Pack and report it as unchanged for an MCP connection, rule, or hook extension.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

People use the preview to decide whether to grant permission. A change made while asking for that decision would bypass it.

### Origin

Established as `cli/disable/preview-is-pure`.

- [`cli/activation-follows-desired-state`](<cli-activation-follows-desired-state.requirement.spec-report.md>)
- Supersedes `cli/hooks/disable/preview-is-pure`.

- Supersedes `cli/knowledge/disable/preview-is-pure`.
- Supersedes `cli/mcps/disable/preview-is-pure`.
- Supersedes `cli/packs/disable/preview-is-pure`.
- Supersedes `cli/rules/disable/preview-is-pure`.
- Supersedes `cli/skills/disable/preview-is-pure`.
- Supersedes `cli/subagents/disable/preview-is-pure`.

## Evidence

Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.

Platform checks using example (per-change).

Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.

## Open questions

Whether an unconfigured target should refuse for every type, or settle as unchanged for every type, is undecided; the policy is split today and the example table records the split as it stands.

## Verification

- [Acceptance platform checks in disable-preview-is-pure.test.ts](<../../packages/core/workspace-features/src/lifecycle/activation/disable-preview-is-pure.test.ts>)
- [Additional process checks in root-activation.e2e.test.ts](<../../apps/cli-e2e/src/root-activation.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/disable/preview-is-pure.requirement.spec.md#disable-preview-describes-the-deactivation-without-changing-any-state>)
