---
type: requirement-spec
id: extensions_acquisition_http-artifacts-verify-content
verification:
  - name: "Memory checks in http-artifacts-verify-content.test.ts"
    source: ../../../../packages/core/workspace-kernel/src/sources/http-artifacts-verify-content.test.ts
---

# HTTP artifacts are bounded and verified against accepted bytes

## Statement

AXM shall download public artifacts over credential-free HTTPS with bounded, validated redirects, hold shared invocation and origin permits through each response disposal, validate all inventory paths before concurrent checks and replay, enforce finite body and aggregate limits while streaming, retain publisher order, and cancel outstanding transfers and discard incomplete content on failure, interruption or digest mismatch.

## Applies to

**Targets:** [Workspace Kernel](../../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/acquisition/http-artifacts-verify-content`.

## Evidence

Memory checks using example, boundary-value (per-change).
