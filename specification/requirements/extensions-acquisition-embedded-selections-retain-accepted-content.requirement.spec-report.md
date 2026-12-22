---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/acquisition/embedded-selections-retain-accepted-content.requirement.spec.md#embedded-selections-retain-their-accepted-content-independently-of-installed-software"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Embedded selections retain their accepted content independently of installed software

## Statement

AXM shall acquire only an explicitly selected package directory through scoped, bounded access to logical resources. A preview shall disclose the selected component, software release, retained location, payload size and affected agents. Revalidation shall reject changed inputs before writes. Acquisition shall preserve safe files, modes and contained links and refuse unsafe, incomplete or ambiguous resources. Failure or interruption shall close the provider and release temporary content. No step shall run the package manager or invoke publisher code.

AXM shall bind the project choice to its ecosystem, direct dependency key, unversioned software identity and logical path. The lock shall retain the exact software Package URL and verified tree separately from extension identity. Normal sync shall use a verified retained copy or reproduce exactly that accepted result through fresh resources, irrespective of installation layout or release syntax. Only explicit update or source replacement may advance acceptance. A same-release tree change requires review. Source changes, shared retention, Pack constraints, execution approval, ownership checks, rollback and withdrawal shall apply to embedded content across extension kinds. Removing a selection shall leave the software dependency and foreign content intact.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>), [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A dependency upgrade or removal must leave the accepted tools of the project reproducible and under the operator's control.

## Evidence

Platform checks using example, decision-table (per-change).

Temporary workspaces exercise native projections, stale decisions and failure recovery. A provider without a filesystem root exercises reopening, isolation and release equality. The process procedure separately packs and installs an npm fixture and compares two layouts.

## Verification

- [Acceptance platform checks in embedded-selection.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/embedded-selection.test.ts>)
- [Additional platform checks in package-admission.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/package-admission.test.ts>)
- [Additional platform checks in package-content.test.ts](<../../packages/core/workspace-kernel/src/sources/package-content.test.ts>)
- [Additional platform checks in testing/package-content.test.ts](<../../packages/core/workspace-features/src/testing/package-content.test.ts>)
- [Additional process checks in embedded-extensions.e2e.test.ts](<../../apps/cli-e2e/src/embedded-extensions.e2e.test.ts>)

---

[View source](<../../specs/requirements/extensions/acquisition/embedded-selections-retain-accepted-content.requirement.spec.md#embedded-selections-retain-their-accepted-content-independently-of-installed-software>)
