---
type: requirement-spec
id: cli_credentials-stay-with-their-registry
verification:
  - name: "Memory checks in credentials-stay-with-their-registry.test.ts"
    source: ../../../packages/supporting/registry-access/src/credentials/credentials-stay-with-their-registry.test.ts
---

# Credentials stay within their Registry origin

## Statement

When authenticating a Registry request, AXM shall present ambient tokens only to the Registry the settings select as the default and otherwise a credential saved under the request's Registry origin or none, shall treat equivalent spellings of one origin as one Registry and any other scheme, host, or port as another, shall make the same decision for request authorization and publication preflight, and shall refuse a Registry redirect rather than send the request on.

## Applies to

**Targets:** [Registry Access](../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

## Supports

- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/credentials-stay-with-their-registry`.

- [`packages/supporting/registry-access/src/credentials/token-resolution.ts`](../../../packages/supporting/registry-access/src/credentials/token-resolution.ts)

- [`packages/supporting/registry-access/src/credentials/credential-key.ts`](../../../packages/supporting/registry-access/src/credentials/credential-key.ts)

- [`packages/supporting/registry-access/src/adapters/request-authorization.ts`](../../../packages/supporting/registry-access/src/adapters/request-authorization.ts)

## Evidence

Memory checks using example (per-change).
