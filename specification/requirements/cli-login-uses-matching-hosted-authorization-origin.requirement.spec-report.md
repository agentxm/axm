---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/login/uses-matching-hosted-authorization-origin.requirement.spec.md#browser-sign-in-uses-the-selected-registrys-paired-web-origin"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Browser sign-in uses the selected Registry's paired web origin

## Statement

When browser sign-in targets a Registry, AXM shall derive the authorization request origin and the expected callback issuer from that Registry's own origin, for the hosted Registries and for the paired local development surface.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

The hosted Registry and web origins are configured as the environment pairs exercised here.

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A terminal and a browser can be involved in one sign-in. Confusion about which session completed could give a different caller access.

### Origin

Established as `cli/login/uses-matching-hosted-authorization-origin`.

- Supersedes `cli/login/browser-sign-in-uses-the-local-web-surface`.

## Evidence

Memory checks using example (per-change).

In-memory evidence verifies request routing and issuer selection but does not establish availability of the deployed authorization endpoint, browser launch, callback exchange, or credential persistence. To close this gap, released CLI browser sign-in is verified against each deployed environment, and these examples are combined with live loopback journey evidence and cli/login/browser-completion-follows-credential-persistence.

## Verification

- [Memory checks in uses-matching-hosted-authorization-origin.test.ts](<../../packages/supporting/registry-access/src/authentication/uses-matching-hosted-authorization-origin.test.ts>)

---

[View source](<../../specs/requirements/cli/login/uses-matching-hosted-authorization-origin.requirement.spec.md#browser-sign-in-uses-the-selected-registrys-paired-web-origin>)
