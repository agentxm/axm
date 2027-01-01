---
type: requirement-spec
id: cli_whoami_reports-safe-effective-identity
verification:
  - name: "Memory checks in reports-safe-effective-identity.test.ts"
    source: ../../../../apps/cli/src/root/auth/reports-safe-effective-identity.test.ts
---

# Identity inspection shows the active identity and permissions

## Statement

When signed in, whoami shall report the handle, Registry, credential type, credential authority, the approving sign-in time when there is one, the name of the trusted publisher behind a workload token when there is one, and source-backed or unavailable expiry from the canonical Registry identity operation in labeled human fields and machine output; it shall report the permission level, its owner and extension allowlist, and enforced extension restrictions only for a limited credential, in the vocabulary a token is described in, and shall exclude email, credential identifiers, token material, and the Registry's internal scope strings and permission markers.

For a trusted publisher acting for an organization, the reported handle shall be the owning organization’s handle. For a user principal it shall remain the user’s handle.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/whoami/reports-safe-effective-identity`.

## Evidence

Memory checks using example, contract (per-change).
