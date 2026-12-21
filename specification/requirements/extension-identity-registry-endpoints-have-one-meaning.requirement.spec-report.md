---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-identity/registry-endpoints-have-one-meaning.requirement.spec.md#a-registry-location-names-one-registry-however-it-is-spelled"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A Registry location names one Registry however it is spelled

## Statement

A Registry location shall be accepted only as an http(s) origin or a file URL without credentials, query, or fragment, and two accepted locations shall name the same Registry exactly when their scheme, normalized host, and effective port (or canonical file directory) agree, while any other location shall be rejected without echoing its secret-bearing parts.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extension-identity/registry-endpoints-have-one-meaning`.

- [`cli/settings-select-default-registry`](<cli-settings-select-default-registry.requirement.spec-report.md>)

- [`cli/credentials-stay-with-their-registry`](<cli-credentials-stay-with-their-registry.requirement.spec-report.md>)

## Evidence

Memory checks using property, example (per-change).

## Verification

- [Memory checks in registry-endpoints-have-one-meaning.test.ts](<../../packages/core/extension-model/src/unstable/extensions/registry-endpoints-have-one-meaning.test.ts>)

---

[View source](<../../specs/requirements/extension-identity/registry-endpoints-have-one-meaning.requirement.spec.md#a-registry-location-names-one-registry-however-it-is-spelled>)
