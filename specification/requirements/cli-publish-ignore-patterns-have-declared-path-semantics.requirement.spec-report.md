---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/ignore-patterns-have-declared-path-semantics.requirement.spec.md#publication-selects-files-with-git-patterns-and-explicit-ordered-overrides"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication selects files with Git patterns and explicit ordered overrides

## Statement

Publish shall apply case-sensitive repository-root, ancestor, and nested .gitignore patterns to all package paths by default, use an explicit ordered include allowlist instead when supplied, apply ordered Git-style exclude rules afterward, automatically retain the type manifest unless explicitly excluded, and always omit Git administration data.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/ignore-patterns-have-declared-path-semantics`.

- [`apps/cli/help/topics/publish.md`](<../../apps/cli/help/topics/publish.md>)

## Evidence

Platform checks using decision-table, example (per-change).

Real inherited .gitignore files establish source-root coordinates and directory kinds.

## Verification

- [Platform checks in ignore-patterns-have-declared-path-semantics.test.ts](<../../packages/core/workspace-features/src/publishing/archive/ignore-patterns-have-declared-path-semantics.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/ignore-patterns-have-declared-path-semantics.requirement.spec.md#publication-selects-files-with-git-patterns-and-explicit-ordered-overrides>)
