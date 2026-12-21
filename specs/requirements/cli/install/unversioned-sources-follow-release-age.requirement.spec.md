---
type: requirement-spec
id: cli_install_unversioned-sources-follow-release-age
verification:
  - name: "Platform checks in unversioned-sources-follow-release-age.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/unversioned-sources-follow-release-age.test.ts
---

# An unversioned source does not grant an explicit-version exception

## Statement

Installing an unversioned Registry source shall select an eligible release under the configured minimum release age for every extension type, refuse when no release is eligible, and preserve holdback evidence when an older release is selected. The one-run release-age override shall permit the younger release and report it as a proposed admission in preview. Preparation shall not change durable workspace state.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/unversioned-sources-follow-release-age`.

- [`cli/policy-overrides-reach-every-blocked-command`](../policy-overrides-reach-every-blocked-command.requirement.spec.md)

## Evidence

Platform checks using decision-table, example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
