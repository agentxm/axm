---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/session/renews-the-stored-session-once.requirement.spec.md#the-transport-renews-a-stored-session-and-nothing-else-does"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The transport renews a stored session, and nothing else does

## Statement

When an invocation presents a stored session, AXM shall renew it before a request whose access token expires within five minutes and once after the Registry rejects it, present the renewed credential on a single retry, report being signed out when the Registry refuses the renewal, keep the session and fail the request with the reason when the Registry cannot be reached or credential storage refuses, never reporting either as being signed out, and never renew an ambient credential.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/session/renews-the-stored-session-once`.

- [`packages/supporting/registry-access/src/adapters/request-authorization.ts`](<../../packages/supporting/registry-access/src/adapters/request-authorization.ts>)

- [`packages/supporting/registry-access/src/credentials/session-refresh.ts`](<../../packages/supporting/registry-access/src/credentials/session-refresh.ts>)
- Supersedes `cli/whoami/refreshes-rejected-stored-credentials`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in renews-the-stored-session-once.test.ts](<../../packages/supporting/registry-access/src/adapters/renews-the-stored-session-once.test.ts>)

---

[View source](<../../specs/requirements/cli/session/renews-the-stored-session-once.requirement.spec.md#the-transport-renews-a-stored-session-and-nothing-else-does>)
