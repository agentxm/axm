---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/withheld-releases-name-recovery-from-the-emitting-command.requirement.spec.md#minimum-release-age-decisions-state-their-outcome-and-recovery"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Minimum release-age decisions state their outcome and recovery

## Statement

When a command holds, refuses, or explicitly allows an otherwise-too-young release under the minimum release age, its diagnostic shall state that observable outcome before the policy mechanism, preserve the release and timing evidence, name recovery routes reachable from the emitting command when action is required, and avoid naming any command the operator did not run. Machine and detailed output shall retain each exception evaluation. Ordinary output shall announce only a proposed new release in preview or a newly accepted release after a surviving commit, including releases supplied through Packs. It shall mark the affected plan or result rows and summarize distinct releases together only when the outcome, exception, scope, age window and displayed UTC eligibility minute agree. It shall identify the releases explicitly when the markers alone cannot identify them, including before confirmation. A one-time override shall name --ignore-release-age. Routine holdbacks shall be informational.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/withheld-releases-name-recovery-from-the-emitting-command`.

## Evidence

Platform checks using example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

## Verification

- [Platform checks in withheld-releases-name-recovery-from-the-emitting-command.test.ts](<../../apps/cli/src/withheld-releases-name-recovery-from-the-emitting-command.test.ts>)

---

[View source](<../../specs/requirements/cli/withheld-releases-name-recovery-from-the-emitting-command.requirement.spec.md#minimum-release-age-decisions-state-their-outcome-and-recovery>)
