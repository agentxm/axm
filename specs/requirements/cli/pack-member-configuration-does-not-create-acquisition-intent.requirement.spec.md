---
type: requirement-spec
id: cli_pack-member-configuration-does-not-create-acquisition-intent
verification:
  - name: "Platform checks in pack-member-configuration-does-not-create-acquisition-intent.test.ts"
    source: ../../../packages/core/workspace-features/src/lifecycle/activation/pack-member-configuration-does-not-create-acquisition-intent.test.ts
---

# Configuring a Pack-supplied member declares no acquisition

## Statement

A settings entry that declares no source shall configure the member an installed Pack supplies under that local name: it shall record only the preferences it states, contribute no dependency root, version constraint, source resolution, or retention claim, and leave the Pack free to advance that member's version; changing activation for a member no direct entry declares shall write such an entry rather than copy the member's source or range, while an entry that does declare a source shall keep its constraint and the refusal that constraint earns.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/pack-member-configuration-does-not-create-acquisition-intent`.

- [`cli/activation-follows-desired-state`](activation-follows-desired-state.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Open questions

Whether a Pack transition that replaces a member identity under the same local name should refuse to carry the preference across, or move it; the current implementation keeps the preference bound to the local name.
