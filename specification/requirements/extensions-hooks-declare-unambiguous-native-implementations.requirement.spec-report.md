---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/hooks/declare-unambiguous-native-implementations.requirement.spec.md#hook-extensions-declare-explicit-native-implementations-with-complete-file-references"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Hook extensions declare explicit native implementations with complete file references

## Statement

A Hook extension shall identify native implementations and bindings uniquely, preserve exact native events and shared behavior, coverage and failure requirements, reference only declared configuration and safe package files, and select an implementation only when target constraints identify it unambiguously while reporting unknown host facts as conditions.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `extensions/hooks/declare-unambiguous-native-implementations`.

## Evidence

Memory checks using example, decision-table (per-change).

[Binding semantics and resolution criteria](<../../docs/architecture/extensions/hooks.md#behavioral-contracts-and-protocol-versions>) govern selection. See the [native event requirement](<agents-catalog-qualifies-native-hook-events.requirement.spec-report.md>) for the scope of a capability claim.

## Verification

- [Memory checks in native-implementations.test.ts](<../../packages/core/extension-model/src/unstable/hooks/native-implementations.test.ts>)

---

[View source](<../../specs/requirements/extensions/hooks/declare-unambiguous-native-implementations.requirement.spec.md#hook-extensions-declare-explicit-native-implementations-with-complete-file-references>)
