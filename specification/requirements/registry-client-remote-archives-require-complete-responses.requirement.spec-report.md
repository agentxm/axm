---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry-client/remote-archives-require-complete-responses.requirement.spec.md#unconditional-archive-acquisition-requires-a-complete-response"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unconditional archive acquisition requires a complete response

## Statement

For an unconditional Registry archive GET, AXM shall accept only a complete 200 response, refuse partial or bodyless success responses before admitting archive bytes, and preserve response evidence without retrying a permanent refusal.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/remote-archives-require-complete-responses`.

- [`packages/supporting/registry-client/specs/registry-openapi.json`](<../../packages/supporting/registry-client/specs/registry-openapi.json>)

## Evidence

Memory checks using contract, decision-table (per-change).

Controlled HTTP responses expose admission, attempts, and failure metadata through the public client factory.

## Verification

- [Memory checks in remote-archives-require-complete-responses.test.ts](<../../packages/supporting/registry-client/src/remote-archives-require-complete-responses.test.ts>)

---

[View source](<../../specs/requirements/registry-client/remote-archives-require-complete-responses.requirement.spec.md#unconditional-archive-acquisition-requires-a-complete-response>)
