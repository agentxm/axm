---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/policy-overrides-reach-every-blocked-command.requirement.spec.md#the-one-shot-release-age-override-reaches-every-command-the-gate-can-block"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The one-shot release-age override reaches every command the gate can block

## Statement

Every command whose outcome the minimum release age can change shall accept --ignore-release-age; that flag shall carry the same one-shot meaning on every command that accepts it and a newly accepted release shall identify the one-shot exception in the operation result; and no other flag shall grant that bypass.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/policy-overrides-reach-every-blocked-command`.

- [`cli/force-bypasses-only-named-policies`](<cli-force-bypasses-only-named-policies.requirement.spec-report.md>)

## Evidence

Platform checks using contract, decision-table, static (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

The decision table exercises root and typed install and update, sync and agent addition. Commands routing into the same handler share its behavior by construction, and the registration and parser checks below do cover every path. To close this gap, the specification harness exports a driver for every gate-blockable command path, letting the decision table run per path.

## Open questions

Whether enabling an already-installed extension should resolve from source at all, or should read only the accepted resolution and never reach the gate. Activation accepts the override today because the gate can block it today; deciding that question may remove activation from the gated inventory instead.

## Verification

- [Platform checks in policy-overrides-reach-every-blocked-command.test.ts](<../../apps/cli/src/cli-flags/policy-overrides-reach-every-blocked-command.test.ts>)

---

[View source](<../../specs/requirements/cli/policy-overrides-reach-every-blocked-command.requirement.spec.md#the-one-shot-release-age-override-reaches-every-command-the-gate-can-block>)
