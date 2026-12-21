---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/pack-transitions-withdraw-dropped-members.requirement.spec.md#pack-transitions-withdraw-the-members-their-target-manifest-drops"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack transitions withdraw the members their target manifest drops

## Statement

When install, a targeted update, or a configured update moves a Pack to a manifest that no longer requires a member no other desired route reaches, AXM shall withdraw that member in the same atomic transition as uninstalling the Pack would, removing its accepted resolution, acquired package, and owned file outputs so the workspace matches a fresh installation of the target intent and reporting it as a removed member, retaining native MCP and Hook registrations and refusing before any write while a retained registration runs the member's package code, and shall keep a member a direct declaration or another Pack still requires.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/pack-transitions-withdraw-dropped-members`.

- [`cli/install/pack-source-switches-are-member-diffed`](<cli-install-pack-source-switches-are-member-diffed.requirement.spec-report.md>)

- [`cli/uninstall/reports-removed-and-retained-state`](<cli-uninstall-reports-removed-and-retained-state.requirement.spec-report.md>)

## Evidence

Platform checks using example, state-transition (per-change).

Production workspace services and a file Registry execute over native temporary directories; examples compare the advanced workspace's files, links and accepted resolutions with a fresh installation of the same intent.

## Open questions

Should a Pack transition that drops a Hook whose retained registration runs package code retain that package and its accepted resolution until the registration is withdrawn, as sync does, instead of refusing as Pack uninstall does?

Two dropped MCP connections that share one source closure each see the other in the prior graph, so both retain the shared package and accepted resolution for a later sync to retire.

## Verification

- [Platform checks in pack-transitions-withdraw-dropped-members.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/packs/pack-transitions-withdraw-dropped-members.test.ts>)

---

[View source](<../../specs/requirements/cli/install/pack-transitions-withdraw-dropped-members.requirement.spec.md#pack-transitions-withdraw-the-members-their-target-manifest-drops>)
