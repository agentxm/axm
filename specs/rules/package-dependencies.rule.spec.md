---
type: rule-spec
verification:
  - name: Exercise package and layer boundaries on fixture imports
    source: ../../scripts/module-boundaries.test.ts
  - name: Exercise the composition and handler exceptions
    source: ../../scripts/composition-root-lint-exceptions.test.ts
---

# Admit a dependency only when both classifications allow it

## Statement

A production library's placement under `packages/core`, `packages/supporting`
or `packages/generic` determines its strategic domain. The library declares
one technical role. An application, tooling library or end-to-end project
has its own role and no library domain. Reject manual domain tags and
ambiguous placement.

An import must satisfy every applicable domain and role constraint. A legal
direction still requires a declared dependency and a public entry point.
Keep the package and slice graphs acyclic. Shared behavior needed by peer
features belongs behind an inward-facing capability. Production code may
never depend on engineering tooling.

## Applies to

**Targets:** [AXM](../axm.system.spec.md).

The two classifications apply to every new project and dependency. A move
that changes the domain requires the same review as a new dependency.

## Exceptions

Tests may use the shared deterministic adapters. The narrow grants for the
extension model, registry protocol, extension content and host primitives
apply only to the named packages. The [dependency matrices](../../docs/architecture/decisions/package-classification-and-dependency-policy.md#decision)
show the allowed directions. The [ESLint configuration](../../eslint.config.mjs)
implements these and lists permitted imports at composition boundaries.

## Rationale

A package can contain a distinctive part of the product yet need to depend
on ordinary adapters. A single layer label cannot decide both questions.

## Authority

Maintainers approve changes to the package boundary under the
[package classification decision](../../docs/architecture/decisions/package-classification-and-dependency-policy.md).

## Supports

[Dependable change process](../axm.system.spec.md#dependable-change-process).

## Related specifications

[Use public contracts](../requirements/system/architecture/public-system-depends-only-on-published-contracts.requirement.spec.md)
and [exercise shipped artifacts](../requirements/system/architecture/e2e-observes-only-shipped-artifacts.requirement.spec.md).
