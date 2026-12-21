---
type: requirement-spec
id: cli_trusted-publishing_refusals-name-the-trusted-publishers-permissions
verification:
  - name: "Memory checks in trusted-publisher-refusals-name-its-permissions.test.ts"
    source: ../../../../apps/cli/src/app-error/trusted-publisher-refusals-name-its-permissions.test.ts
---

# A refused workload token points at the trusted publisher's permissions

## Statement

When the invocation's credential for its default Registry comes from a GitHub Actions identity and the Registry forbids an operation for the credential's scope or resource limits or for a publish rule other than an exhausted quota or plan limit, AXM shall recover by pointing at the trusted publisher's permissions on the selected Registry's web surface rather than at a signed-in session, on the command and plan-step paths alike, and shall leave every other refusal and every other credential's refusal as the Registry's own recovery reads.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/trusted-publishing/refusals-name-the-trusted-publishers-permissions`.

- [`apps/cli/help/topics/environment.md`](../../../../apps/cli/help/topics/environment.md)

## Evidence

Memory checks using decision-table (per-change).
