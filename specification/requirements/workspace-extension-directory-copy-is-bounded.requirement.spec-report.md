---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/extension-directory-copy-is-bounded.requirement.spec.md#extension-directory-copies-have-finite-byte-and-entry-limits"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Extension directory copies have finite byte and entry limits

## Statement

AXM shall reject an extension directory that exceeds finite byte or entry limits before writing its target tree and stream admitted content with bounded filesystem work.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/extension-directory-copy-is-bounded`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Platform checks using boundary-value, example (per-change).

A temporary source and destination make the copied bytes, entry count, typed refusal, and absence of target writes directly observable.

## Verification

- [Platform checks in extension-directory-copy-is-bounded.test.ts](<../../packages/core/workspace-kernel/src/acquisition/extension-directory-copy-is-bounded.test.ts>)

---

[View source](<../../specs/requirements/workspace/extension-directory-copy-is-bounded.requirement.spec.md#extension-directory-copies-have-finite-byte-and-entry-limits>)
