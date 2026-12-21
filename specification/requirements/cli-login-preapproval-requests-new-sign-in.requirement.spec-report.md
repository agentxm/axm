---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/preapproval-requests-new-sign-in.requirement.spec.md#login-preapproval-starts-a-new-sign-in-over-a-valid-session-in-every-mode"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Login preapproval starts a new sign-in over a valid session in every mode

## Statement

When a valid registry session already exists, login with preapproval shall start a new sign-in without asking in interactive, machine-output, and non-interactive modes, while login without preapproval shall keep the session and report the kept account in modes that cannot ask and shall ask before replacing it in a mode that can.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/preapproval-requests-new-sign-in`.

- [`packages/supporting/registry-access/src/authentication/login.ts`](<../../packages/supporting/registry-access/src/authentication/login.ts>)

## Evidence

Memory checks using example (per-change).

The kept-session outcome carries the Registry host and handle a caller renders; that the rendered guidance names the preapproval command (`axm login --yes`) is a boundary rendering decision this capability cannot observe. To close this gap, an apps/cli specification owns the already-signed-in rendering for login, or the rendered suggestion set becomes observable from this capability.

## Verification

- [Memory checks in preapproval-requests-new-sign-in.test.ts](<../../packages/supporting/registry-access/src/authentication/preapproval-requests-new-sign-in.test.ts>)

---

[View source](<../../specs/requirements/cli/login/preapproval-requests-new-sign-in.requirement.spec.md#login-preapproval-starts-a-new-sign-in-over-a-valid-session-in-every-mode>)
