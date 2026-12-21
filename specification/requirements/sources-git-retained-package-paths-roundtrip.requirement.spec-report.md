---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/sources/git/retained-package-paths-roundtrip.requirement.spec.md#generic-git-source-locators-retain-selected-package-paths-and-revisions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Generic Git source locators retain selected package paths and revisions

## Statement

AXM shall preserve a selected repository-relative package path and requested revision when serializing and resolving a Git source hosted outside the built-in forge grammars. It shall reject malformed or escaping package selectors before acquisition.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `sources/git/retained-package-paths-roundtrip`.

## Evidence

Platform checks using example, decision-table (per-change).

The public source parser and printer determine the identity passed to acquisition.

## Verification

- [Platform checks in retained-package-paths-roundtrip.test.ts](<../../packages/core/workspace-kernel/src/sources/retained-package-paths-roundtrip.test.ts>)

---

[View source](<../../specs/requirements/sources/git/retained-package-paths-roundtrip.requirement.spec.md#generic-git-source-locators-retain-selected-package-paths-and-revisions>)
