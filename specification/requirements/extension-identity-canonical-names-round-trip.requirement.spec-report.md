---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-identity/canonical-names-round-trip.requirement.spec.md#a-canonical-extension-name-always-parses-back-to-the-identity-that-produced-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A canonical extension name always parses back to the identity that produced it

## Statement

A fully qualified name or owner handle produced from an extension identity shall parse back to exactly that identity.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-identity/canonical-names-round-trip`.

## Evidence

Memory checks using property, example (per-change).

## Verification

- [Memory checks in canonical-names-round-trip.test.ts](<../../packages/core/extension-model/src/unstable/extensions/canonical-names-round-trip.test.ts>)

---

[View source](<../../specs/requirements/extension-identity/canonical-names-round-trip.requirement.spec.md#a-canonical-extension-name-always-parses-back-to-the-identity-that-produced-it>)
