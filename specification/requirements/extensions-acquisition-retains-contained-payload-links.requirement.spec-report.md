---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/acquisition/retains-contained-payload-links.requirement.spec.md#acquired-package-copies-preserve-contained-links-and-supporting-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Acquired package copies preserve contained links and supporting content

## Statement

When copying an acquired package, AXM shall preserve file bytes, executable permissions, relative layout, empty directories, supporting files, and relocatable links contained within the package, and shall refuse escaping links before writing the destination.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/acquisition/retains-contained-payload-links`.

## Evidence

Platform checks using example (per-change).

Native file modes and symbolic links establish payload fidelity and containment during a real copy.

## Verification

- [Platform checks in retains-contained-payload-links.test.ts](<../../packages/core/workspace-kernel/src/acquisition/retains-contained-payload-links.test.ts>)

## Related specifications

**Quality attribute**

- [Integrity](<../quality/integrity/integrity.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/extensions/acquisition/retains-contained-payload-links.requirement.spec.md#acquired-package-copies-preserve-contained-links-and-supporting-content>)
