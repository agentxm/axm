---
type: requirement-spec
id: cli_credentials_native-keychain-packaging
verification:
  - name: "Acceptance platform checks in credential-store-native.test.ts"
    source: ../../../../packages/supporting/registry-access/src/credentials/credential-store-native.test.ts
  - name: "Additional binary checks in binary-keychain.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/binary-keychain.e2e.test.ts
---

# Mac installations share native credentials and respect access failures

## Statement

Supported Mac installations shall share credentials across copies of the same executable through the OS keychain, allow restricted-file recovery for a missing item or unavailable module, and stop with a sanitized error on native access failure without choosing or overwriting another credential.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Platform reach](../../../axm.system.spec.md#platform-reach)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A supported environment should give its users the same confidence in the outcome of an operation.

### Origin

Established as `cli/credentials/native-keychain-packaging`.

- [`packages/supporting/registry-access/src/credentials/credential-store.ts`](../../../../packages/supporting/registry-access/src/credentials/credential-store.ts)

## Evidence

Runs the selected Darwin artifact outside the repository with synthetic Registry credentials and a disposable default keychain, verifies persistence across processes without fallback, and restores the previous keychain settings.

Platform checks using example (per-change).

The adapter examples use a real restricted credential file and an injected native entry loader; binary-bound examples exercise the packaged native addon against a disposable macOS keychain.
