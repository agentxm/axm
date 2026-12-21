---
type: requirement-spec
id: extension-identity_registry-endpoints-have-one-meaning
verification:
  - name: "Memory checks in registry-endpoints-have-one-meaning.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/extensions/registry-endpoints-have-one-meaning.test.ts
---

# A Registry location names one Registry however it is spelled

## Statement

A Registry location shall be accepted only as an http(s) origin or a file URL without credentials, query, or fragment, and two accepted locations shall name the same Registry exactly when their scheme, normalized host, and effective port (or canonical file directory) agree, while any other location shall be rejected without echoing its secret-bearing parts.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extension-identity/registry-endpoints-have-one-meaning`.

- [`cli/settings-select-default-registry`](../cli/settings-select-default-registry.requirement.spec.md)

- [`cli/credentials-stay-with-their-registry`](../cli/credentials-stay-with-their-registry.requirement.spec.md)

## Evidence

Memory checks using property, example (per-change).
