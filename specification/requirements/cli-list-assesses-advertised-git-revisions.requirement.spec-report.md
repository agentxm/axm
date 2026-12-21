---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/list/assesses-advertised-git-revisions.requirement.spec.md#git-currency-compares-advertised-branch-tips-without-acquiring-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Git currency compares advertised branch tips without acquiring content

## Statement

When checking Git currency, AXM shall report movement of the selected branch or default HEAD by comparing its advertised commit with the accepted commit, even when a package tree is unchanged. This describes a resolution change only. Tags and commits remain pinned. An unavailable or unadvertised branch shall leave currency unknown. Inspection shall not check out package content.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/assesses-advertised-git-revisions`.

- [`cli/update/advances-resolution-within-intent`](<cli-update-advances-resolution-within-intent.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

A real local Git daemon advertises distinct branches, package trees and a tag to the production Git transport.

Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.

## Verification

- [Acceptance platform checks in assesses-advertised-git-revisions.test.ts](<../../packages/core/workspace-features/src/inspection/extension-list/assesses-advertised-git-revisions.test.ts>)
- [Additional process checks in update-source-selection.e2e.test.ts](<../../apps/cli-e2e/src/update-source-selection.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/list/assesses-advertised-git-revisions.requirement.spec.md#git-currency-compares-advertised-branch-tips-without-acquiring-content>)
