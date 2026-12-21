---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/failures-render-identically-on-direct-and-plan-paths.requirement.spec.md#a-failure-reads-the-same-whether-a-command-or-a-plan-step-reports-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A failure reads the same whether a command or a plan step reports it

## Statement

A request that requires missing workspace initialization shall be a usage refusal with setup recovery on both direct and plan paths. A typed failure shall report the same category, exit code, title, detail, structured problem, recorded evidence, and stated recoveries, each recovery's command addressed to the scope it runs in, whether it surfaces directly at the command boundary or settles a plan step.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

Where a failure states no recovery, the command boundary offers its category's generic recovery and a plan offers the command's own route; cli/non-success-results-name-a-fitting-recovery owns the plan's choice, so only stated recoveries are compared.

An operation's message names the failed unit's settled message; the failure's own sentence is the unit's error message, which the plan result carries at verbose detail.

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/failures-render-identically-on-direct-and-plan-paths`.

- `apps/cli/src/app-error/conversions.test.ts`

- `apps/cli/src/app-error/conversions/extension-materialization.test.ts`

## Evidence

Platform checks using decision-table, example (per-change).

The two paths share only the kernel's rendering of the typed failure and diverge where the envelope is built, so each row compares their printed output in process: the direct column is the runtime's classification of a failure the workspace boundary addressed to its scope (exit code and machine error document); the plan column is an applied one-unit plan resolved by the plan pipeline over a temporary workspace and written by the plan-family renderer (exit code and plan result document).

Inputs appear only in human output and are compared on the failure each human renderer is handed, not on painted text; the plan-family human render does not list them. To close this gap, compare painted text once the plan-family human render lists a failure's inputs.

A selection the terminal could not obtain renders the terminal interaction's own guidance when that interaction supplied it; selection happens before any plan exists, so no plan step carries it. To close this gap, bind a plan-step example here if extension selection ever runs inside a plan.

## Verification

- [Platform checks in failures-render-identically-on-direct-and-plan-paths.test.ts](<../../apps/cli/src/failures-render-identically-on-direct-and-plan-paths.test.ts>)

---

[View source](<../../specs/requirements/cli/failures-render-identically-on-direct-and-plan-paths.requirement.spec.md#a-failure-reads-the-same-whether-a-command-or-a-plan-step-reports-it>)
