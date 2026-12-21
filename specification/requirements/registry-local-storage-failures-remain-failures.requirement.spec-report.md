---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry/local-storage-failures-remain-failures.requirement.spec.md#local-registry-storage-failures-remain-failures"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local Registry storage failures remain failures

## Statement

AXM shall distinguish an absent local Registry entry from a failed existence or directory read, report an attributed operation failure for the latter instead of claiming absence or an empty catalog, and preserve existing publication files when index existence cannot be determined.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `registry/local-storage-failures-remain-failures`.

- [`cli/publish/preview-is-pure`](<cli-publish-preview-is-pure.requirement.spec-report.md>)

## Evidence

Platform checks using example, contract (per-change).

Controlled FileSystem failures exercise the public local Registry client over temporary native files; byte and directory readback proves failed inspection preserves existing publications and releases the publication lock.

## Verification

- [Platform checks in local-storage-failures.test.ts](<../../packages/supporting/registry-client/src/local-storage-failures.test.ts>)

## Related specifications

**Quality attribute**

- [Reliability](<../quality/reliability/reliability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/registry/local-storage-failures-remain-failures.requirement.spec.md#local-registry-storage-failures-remain-failures>)
