---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/cross-filesystem-source-publishes.requirement.spec.md#a-source-on-another-filesystem-publishes-through-sibling-staging"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A source on another filesystem publishes through sibling staging

## Statement

AXM shall copy a verified source tree from a different filesystem into canonical sibling staging before publishing it, so cross-filesystem rename restrictions cannot leave a partial canonical package.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `workspace/cross-filesystem-source-publishes`.

- [`docs/architecture/workspace/execution.md`](<../../docs/architecture/workspace/execution.md>)

## Evidence

Process checks using example (per-change).

Separate tmpfs and ordinary temporary directories expose real cross-filesystem rename constraints while the canonical staging and backup paths remain inspectable.

## Verification

- [Process checks in cross-filesystem-source-publishes.test.ts](<../../packages/core/workspace-kernel/src/acquisition/cross-filesystem-source-publishes.test.ts>)

---

[View source](<../../specs/requirements/workspace/cross-filesystem-source-publishes.requirement.spec.md#a-source-on-another-filesystem-publishes-through-sibling-staging>)
