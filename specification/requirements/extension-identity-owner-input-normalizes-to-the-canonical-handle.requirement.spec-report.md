---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-identity/owner-input-normalizes-to-the-canonical-handle.requirement.spec.md#owner-input-that-differs-only-by-whitespace-or-letter-case-normalizes-to-the-canonical-handle"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Owner input that differs only by whitespace or letter case normalizes to the canonical handle

## Statement

Owner input that differs from a canonical owner handle only by surrounding whitespace or letter case shall normalize to that canonical lower-case handle.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-identity/owner-input-normalizes-to-the-canonical-handle`.

- [`extension-identity/canonical-names-round-trip`](<extension-identity-canonical-names-round-trip.requirement.spec-report.md>)

## Evidence

Memory checks using property, example (per-change).

## Verification

- [Memory checks in owner-input-normalizes-to-the-canonical-handle.test.ts](<../../packages/core/extension-model/src/unstable/extensions/owner-input-normalizes-to-the-canonical-handle.test.ts>)

---

[View source](<../../specs/requirements/extension-identity/owner-input-normalizes-to-the-canonical-handle.requirement.spec.md#owner-input-that-differs-only-by-whitespace-or-letter-case-normalizes-to-the-canonical-handle>)
