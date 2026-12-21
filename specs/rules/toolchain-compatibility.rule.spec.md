---
type: rule-spec
verification:
  - name: Check the runtime floor against workspace tool versions
    source: ../../scripts/check-ci-toolchain.mjs
  - name: Check both compiler aliases in the package catalog
    source: ../../scripts/typescript-aliases.test.ts
---

# Keep the development toolchain compatible with published packages

## Statement

Node consumers declare a minimum runtime of 24.21.0. The development pin must
remain at or above that floor on the same major version. Pin Node types to
that major and review these three choices together before moving to a new
line. Native executable packages have no Node runtime requirement.

Use the native TypeScript 7 compiler with Effect diagnostics for type checks
and the TypeScript 6 compatibility package for programmatic consumers and
declaration builds. Keep the aliases separate until TypeScript 7.1 or later
supports the required compiler API, lint peers and workspace package
resolution. Reconcile the catalog and checks together when that condition
holds.

## Applies to

**Targets:** [AXM](../axm.system.spec.md).

The [runtime pins](../../mise.toml) and [package catalog](../../pnpm-workspace.yaml)
select the exact tools. Build and verify native executables with the same
pinned Bun version.

## Rationale

Newer type definitions can admit an API absent from a supported runtime.
Some build tools need a stable TypeScript compiler API independent of the
compiler used to check sources.

## Authority

- [Runtime floor decision](../../docs/architecture/decisions/node-runtime-floor.md#accepted-choice)
- [Compiler compatibility and exit conditions](../../docs/architecture/decisions/typescript-dual-alias.md#supersession-and-reconsideration)

## Supports

[Platform reach](../axm.system.spec.md#platform-reach) and
[dependable change process](../axm.system.spec.md#dependable-change-process).

## Evidence

A successful run on a newer development patch establishes behavior on that
patch. The minimum version check compares declarations only.
