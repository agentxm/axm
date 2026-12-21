---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/extensions/install/refuses-overlapping-package-addresses.requirement.spec.md#retained-package-source-addresses-preserve-exclusive-ownership"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Retained package source addresses preserve exclusive ownership

## Statement

Before an install changes workspace state, AXM shall refuse distinct retained packages whose source-address paths coincide or overlap on supported filesystems, including case-insensitive spelling, and shall refuse an existing destination or replacement scratch path without accepted ownership. Repeated selected components of the same retained package shall share its address.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/extensions/install/refuses-overlapping-package-addresses`.

- [`docs/architecture/extensions/source-compatible-distribution.md`](<../../docs/architecture/extensions/source-compatible-distribution.md>)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in refuses-overlapping-package-addresses.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/refuses-overlapping-package-addresses.test.ts>)

---

[View source](<../../specs/requirements/cli/extensions/install/refuses-overlapping-package-addresses.requirement.spec.md#retained-package-source-addresses-preserve-exclusive-ownership>)
