---
type: requirement-spec
id: cli_install_pack-transitions-withdraw-dropped-members
verification:
  - name: "Platform checks in pack-transitions-withdraw-dropped-members.test.ts"
    source: ../../../../packages/core/workspace-features/src/lifecycle/install/packs/pack-transitions-withdraw-dropped-members.test.ts
---

# Pack transitions withdraw the members their target manifest drops

## Statement

When install, a targeted update, or a configured update moves a Pack to a manifest that no longer requires a member no other desired route reaches, AXM shall withdraw that member in the same atomic transition as uninstalling the Pack would, removing its accepted resolution, acquired package, and owned file outputs so the workspace matches a fresh installation of the target intent and reporting it as a removed member, retaining native MCP and Hook registrations and refusing before any write while a retained registration runs the member's package code, and shall keep a member a direct declaration or another Pack still requires.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/pack-transitions-withdraw-dropped-members`.

- [`cli/install/pack-source-switches-are-member-diffed`](pack-source-switches-are-member-diffed.requirement.spec.md)

- [`cli/uninstall/reports-removed-and-retained-state`](../uninstall/reports-removed-and-retained-state.requirement.spec.md)

## Evidence

Platform checks using example, state-transition (per-change).

Production workspace services and a file Registry execute over native temporary directories; examples compare the advanced workspace's files, links and accepted resolutions with a fresh installation of the same intent.

## Open questions

Should a Pack transition that drops a Hook whose retained registration runs package code retain that package and its accepted resolution until the registration is withdrawn, as sync does, instead of refusing as Pack uninstall does?

Two dropped MCP connections that share one source closure each see the other in the prior graph, so both retain the shared package and accepted resolution for a later sync to retire.
