---
type: requirement-spec
id: cli_extensions_install_refuses-overlapping-package-addresses
verification:
  - name: "Platform checks in refuses-overlapping-package-addresses.test.ts"
    source: ../../../../../packages/core/workspace-features/src/lifecycle/install/refuses-overlapping-package-addresses.test.ts
---

# Retained package source addresses preserve exclusive ownership

## Statement

Before an install changes workspace state, AXM shall refuse distinct retained packages whose source-address paths coincide or overlap on supported filesystems, including case-insensitive spelling, and shall refuse an existing destination or replacement scratch path without accepted ownership. Repeated selected components of the same retained package shall share its address.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../../axm.system.spec.md#extension-adoption)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)
- [Trustworthy distribution](../../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/extensions/install/refuses-overlapping-package-addresses`.

- [`docs/architecture/extensions/source-compatible-distribution.md`](../../../../../docs/architecture/extensions/source-compatible-distribution.md)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
