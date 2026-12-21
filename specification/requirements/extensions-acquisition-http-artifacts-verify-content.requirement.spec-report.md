---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extensions/acquisition/http-artifacts-verify-content.requirement.spec.md#http-artifacts-are-bounded-and-verified-against-accepted-bytes"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# HTTP artifacts are bounded and verified against accepted bytes

## Statement

AXM shall download public artifacts over credential-free HTTPS with bounded, validated redirects, hold shared invocation and origin permits through each response disposal, validate all inventory paths before concurrent checks and replay, enforce finite body and aggregate limits while streaming, retain publisher order, and cancel outstanding transfers and discard incomplete content on failure, interruption or digest mismatch.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `extensions/acquisition/http-artifacts-verify-content`.

## Evidence

Memory checks using example, boundary-value (per-change).

## Verification

- [Memory checks in http-artifacts-verify-content.test.ts](<../../packages/core/workspace-kernel/src/sources/http-artifacts-verify-content.test.ts>)

---

[View source](<../../specs/requirements/extensions/acquisition/http-artifacts-verify-content.requirement.spec.md#http-artifacts-are-bounded-and-verified-against-accepted-bytes>)
