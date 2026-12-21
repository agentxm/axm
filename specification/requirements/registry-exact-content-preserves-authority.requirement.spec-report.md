---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry/exact-content-preserves-authority.requirement.spec.md#exact-content-admission-binds-each-allowance-to-the-submitted-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Exact content admission binds each allowance to the submitted content

## Statement

AXM shall accept an exact-content admission response only when every submitted caller key has exactly one outcome and every allowance echoes the submitted extension identity, publisher binding, version, and integrity, without treating selection evidence or a validity interval as content authorization.

## Applies to

**Targets:** [Registry Protocol](<../components/registry-protocol/registry-protocol.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry/exact-content-preserves-authority`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in exact-content-preserves-authority.test.ts](<../../packages/core/registry-protocol/src/unstable/registry/exact-content-preserves-authority.test.ts>)

---

[View source](<../../specs/requirements/registry/exact-content-preserves-authority.requirement.spec.md#exact-content-admission-binds-each-allowance-to-the-submitted-content>)
