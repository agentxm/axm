---
type: requirement-spec
id: registry-client_remote-archives-require-complete-responses
verification:
  - name: "Memory checks in remote-archives-require-complete-responses.test.ts"
    source: ../../../packages/supporting/registry-client/src/remote-archives-require-complete-responses.test.ts
---

# Unconditional archive acquisition requires a complete response

## Statement

For an unconditional Registry archive GET, AXM shall accept only a complete 200 response, refuse partial or bodyless success responses before admitting archive bytes, and preserve response evidence without retrying a permanent refusal.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/remote-archives-require-complete-responses`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](../../../packages/supporting/registry-client/specs/registry-openapi.json)

## Evidence

Memory checks using contract, decision-table (per-change).

Controlled HTTP responses expose admission, attempts, and failure metadata through the public client factory.
