---
type: requirement-spec
id: cli_session_renews-the-stored-session-once
verification:
  - name: "Memory checks in renews-the-stored-session-once.test.ts"
    source: ../../../../packages/supporting/registry-access/src/adapters/renews-the-stored-session-once.test.ts
---

# The transport renews a stored session, and nothing else does

## Statement

When an invocation presents a stored session, AXM shall renew it before a request whose access token expires within five minutes and once after the Registry rejects it, present the renewed credential on a single retry, report being signed out when the Registry refuses the renewal, keep the session and fail the request with the reason when the Registry cannot be reached or credential storage refuses, never reporting either as being signed out, and never renew an ambient credential.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/session/renews-the-stored-session-once`.

- [`packages/supporting/registry-access/src/adapters/request-authorization.ts`](../../../../packages/supporting/registry-access/src/adapters/request-authorization.ts)

- [`packages/supporting/registry-access/src/credentials/session-refresh.ts`](../../../../packages/supporting/registry-access/src/credentials/session-refresh.ts)
- Supersedes `cli/whoami/refreshes-rejected-stored-credentials`.

## Evidence

Memory checks using example (per-change).
