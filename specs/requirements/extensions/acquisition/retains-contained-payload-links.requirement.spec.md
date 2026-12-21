---
type: requirement-spec
id: extensions_acquisition_retains-contained-payload-links
quality_attributes: [integrity]
verification:
  - name: "Platform checks in retains-contained-payload-links.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/acquisition/retains-contained-payload-links.test.ts
---

# Acquired package copies preserve contained links and supporting content

## Statement

When copying an acquired package, AXM shall preserve file bytes, executable permissions, relative layout, empty directories, supporting files, and relocatable links contained within the package, and shall refuse escaping links before writing the destination.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/acquisition/retains-contained-payload-links`.

## Evidence

Platform checks using example (per-change).

Native file modes and symbolic links establish payload fidelity and containment during a real copy.
