---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry/operations-require-supported-transport.requirement.spec.md#a-registry-operation-runs-only-on-a-transport-that-implements-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A Registry operation runs only on a transport that implements it

## Statement

AXM shall serve reads, discovery, publication, and visibility from both http(s) and file Registries, and shall refuse lifecycle management and authentication against a file Registry with a typed unsupported-operation result naming the operation and the Registry, before any request, credential, or filesystem change.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `registry/operations-require-supported-transport`.

- [`packages/supporting/registry-client/src/capabilities.ts`](<../../packages/supporting/registry-client/src/capabilities.ts>)

## Evidence

Memory checks using example (per-change).

Only a real invocation against a controlled HTTP origin shows the settings-selected default Registry reaching the wire, an invalid selection being refused before any credential is read or request leaves the process, and a file Registry refusing lifecycle and authentication commands.

## Open questions

Whether a file Registry should later implement lifecycle management is undecided; this delivery refuses it.

## Verification

- [Acceptance memory checks in operations-require-supported-transport.test.ts](<../../packages/supporting/registry-client/src/operations-require-supported-transport.test.ts>)
- [Additional process checks in registry-service-origin.e2e.test.ts](<../../apps/cli-e2e/src/registry-service-origin.e2e.test.ts>)

---

[View source](<../../specs/requirements/registry/operations-require-supported-transport.requirement.spec.md#a-registry-operation-runs-only-on-a-transport-that-implements-it>)
