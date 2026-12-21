---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/packs/source-inherited-members-share-one-source-view.requirement.spec.md#git-and-path-packs-inherit-members-from-one-source-view"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Git and path Packs inherit members from one source view

## Statement

A Git or path Pack shall resolve sourceless members by declared identity from the same source view as the Pack, shall refuse ambiguous identities, and shall record the Pack's immutable resolution and member identities in accepted lock authority.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `packs/source-inherited-members-share-one-source-view`.

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](<extension-discovery-all-manifest-kinds-from-git-and-path.requirement.spec-report.md>)

## Evidence

Process checks using example, invariant (per-change).

The Git example clones one committed fixture through the production provider and compares the accepted commit on the Pack with its captured member candidate; the path example expands that captured source view without reacquisition.

## Verification

- [Process checks in packs-inherit-members-from-one-source-view.test.ts](<../../packages/core/workspace-kernel/src/resolution/packs-inherit-members-from-one-source-view.test.ts>)

---

[View source](<../../specs/requirements/packs/source-inherited-members-share-one-source-view.requirement.spec.md#git-and-path-packs-inherit-members-from-one-source-view>)
