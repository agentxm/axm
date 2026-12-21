---
type: requirement-spec
id: extension-identity_owner-input-normalizes-to-the-canonical-handle
verification:
  - name: "Memory checks in owner-input-normalizes-to-the-canonical-handle.test.ts"
    source: ../../../packages/core/extension-model/src/unstable/extensions/owner-input-normalizes-to-the-canonical-handle.test.ts
---

# Owner input that differs only by whitespace or letter case normalizes to the canonical handle

## Statement

Owner input that differs from a canonical owner handle only by surrounding whitespace or letter case shall normalize to that canonical lower-case handle.

## Applies to

**Targets:** [Extension Model](../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extension-identity/owner-input-normalizes-to-the-canonical-handle`.

- [`extension-identity/canonical-names-round-trip`](canonical-names-round-trip.requirement.spec.md)

## Evidence

Memory checks using property, example (per-change).
