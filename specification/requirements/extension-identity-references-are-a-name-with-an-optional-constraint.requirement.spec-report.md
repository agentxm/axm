---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-identity/references-are-a-name-with-an-optional-constraint.requirement.spec.md#an-extension-reference-is-a-fully-qualified-name-with-an-optional-version-constraint"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An extension reference is a fully qualified name with an optional version constraint

## Statement

An extension reference shall identify exactly the extension its fully qualified name identifies regardless of any appended version constraint, and a reference whose appended constraint is not a valid version constraint shall be rejected with guidance naming the version constraint.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-identity/references-are-a-name-with-an-optional-constraint`.

- [`extension-identity/canonical-names-round-trip`](<extension-identity-canonical-names-round-trip.requirement.spec-report.md>)

- [`extension-identity/malformed-names-are-rejected`](<extension-identity-malformed-names-are-rejected.requirement.spec-report.md>)

## Evidence

Memory checks using property, example (per-change).

## Verification

- [Memory checks in references-are-a-name-with-an-optional-constraint.test.ts](<../../packages/core/extension-model/src/unstable/extensions/references-are-a-name-with-an-optional-constraint.test.ts>)

---

[View source](<../../specs/requirements/extension-identity/references-are-a-name-with-an-optional-constraint.requirement.spec.md#an-extension-reference-is-a-fully-qualified-name-with-an-optional-version-constraint>)
