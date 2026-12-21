---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/session/concurrent-renewal-spends-one-refresh-token.requirement.spec.md#concurrent-invocations-spend-one-refresh-token-and-end-with-one-session"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Concurrent invocations spend one refresh token and end with one session

## Statement

When several invocations sharing a credential home renew the same session at once, AXM shall present the refresh token to the Registry once, leave exactly one valid session stored, answer every invocation with the session that was stored, and, when the Registry ends the session, erase it and answer every invocation that it ended without presenting the refused refresh token again.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

Registry refresh tokens rotate with reuse detection: presenting a spent one ends the whole family.

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/session/concurrent-renewal-spends-one-refresh-token`.

- [`packages/supporting/registry-access/src/credentials/session-refresh.ts`](<../../packages/supporting/registry-access/src/credentials/session-refresh.ts>)

- [`packages/supporting/registry-access/src/credentials/credential-store.ts`](<../../packages/supporting/registry-access/src/credentials/credential-store.ts>)

## Evidence

Memory checks using example (per-change).

Only separate processes over one credential home exercise the cross-process file lock and the re-read under it; an in-memory permit shared by fibers proves neither.

## Verification

- [Acceptance memory checks in concurrent-renewal-spends-one-refresh-token.test.ts](<../../packages/supporting/registry-access/src/credentials/concurrent-renewal-spends-one-refresh-token.test.ts>)
- [Additional process checks in concurrent-session-renewal.e2e.test.ts](<../../apps/cli-e2e/src/concurrent-session-renewal.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/session/concurrent-renewal-spends-one-refresh-token.requirement.spec.md#concurrent-invocations-spend-one-refresh-token-and-end-with-one-session>)
