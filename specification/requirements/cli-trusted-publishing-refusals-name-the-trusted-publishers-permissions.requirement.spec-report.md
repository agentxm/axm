---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/trusted-publishing/refusals-name-the-trusted-publishers-permissions.requirement.spec.md#a-refused-workload-token-points-at-the-trusted-publishers-permissions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A refused workload token points at the trusted publisher's permissions

## Statement

When the invocation's credential for its default Registry comes from a GitHub Actions identity and the Registry forbids an operation for the credential's scope or resource limits or for a publish rule other than an exhausted quota or plan limit, AXM shall recover by pointing at the trusted publisher's permissions on the selected Registry's web surface rather than at a signed-in session, on the command and plan-step paths alike, and shall leave every other refusal and every other credential's refusal as the Registry's own recovery reads.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/trusted-publishing/refusals-name-the-trusted-publishers-permissions`.

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

## Evidence

Memory checks using decision-table (per-change).

## Verification

- [Memory checks in trusted-publisher-refusals-name-its-permissions.test.ts](<../../apps/cli/src/app-error/trusted-publisher-refusals-name-its-permissions.test.ts>)

---

[View source](<../../specs/requirements/cli/trusted-publishing/refusals-name-the-trusted-publishers-permissions.requirement.spec.md#a-refused-workload-token-points-at-the-trusted-publishers-permissions>)
