---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-identity/malformed-names-are-rejected.requirement.spec.md#a-malformed-extension-name-is-rejected-with-a-typed-failure-naming-the-input"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A malformed extension name is rejected with a typed failure naming the input

## Statement

A reference that does not match the extension name grammar, including any bare name, shall be rejected with a typed failure that preserves the offending input.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `extension-identity/malformed-names-are-rejected`.

## Evidence

Memory checks using decision-table, property, example (per-change).

## Verification

- [Memory checks in malformed-names-are-rejected.test.ts](<../../packages/core/extension-model/src/unstable/extensions/malformed-names-are-rejected.test.ts>)

---

[View source](<../../specs/requirements/extension-identity/malformed-names-are-rejected.requirement.spec.md#a-malformed-extension-name-is-rejected-with-a-typed-failure-naming-the-input>)
