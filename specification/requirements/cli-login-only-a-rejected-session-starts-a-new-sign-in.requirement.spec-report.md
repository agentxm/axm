---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/only-a-rejected-session-starts-a-new-sign-in.requirement.spec.md#login-replaces-a-stored-session-only-when-the-registry-rejects-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Login replaces a stored session only when the Registry rejects it

## Statement

When login finds a stored session, AXM shall ask the Registry who it is through the transport that renews a stored session, without naming the stored access token; it shall start a new sign-in when the Registry rejects the credential, and shall report the failure and start no sign-in when the Registry cannot be asked.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

The transport renews a stored session before and after a rejection, as cli/session/renews-the-stored-session-once requires, so a rejection that reaches login is the Registry's answer about the session and not about a lapsed access token.

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/only-a-rejected-session-starts-a-new-sign-in`.

- [`packages/supporting/registry-access/src/authentication/login.ts`](<../../packages/supporting/registry-access/src/authentication/login.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in only-a-rejected-session-starts-a-new-sign-in.test.ts](<../../packages/supporting/registry-access/src/authentication/only-a-rejected-session-starts-a-new-sign-in.test.ts>)

---

[View source](<../../specs/requirements/cli/login/only-a-rejected-session-starts-a-new-sign-in.requirement.spec.md#login-replaces-a-stored-session-only-when-the-registry-rejects-it>)
