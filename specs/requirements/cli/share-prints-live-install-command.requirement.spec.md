---
type: requirement-spec
id: cli_share-prints-live-install-command
verification:
  - name: "Process checks in share-workspace.test.ts"
    source: ../../../packages/core/workspace-features/src/sharing/share-workspace.test.ts
---

# Share prints live install and package recommendation output without writing

## Statement

Share shall refuse a checkout without an origin remote and otherwise shall report origin availability and print one install command whose typed selectors identify the distributable extensions the checkout offers, and never a package it holds from another publisher, with existing skills named by their source-relative paths, without requiring AXM setup; when an ecosystem is selected, it shall emit that ecosystem's portable agent extension recommendations with their Git source pinned to the sole tag at HEAD, without writing workspace state.

## Applies to

**Targets:** [Workspace Features](../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `cli/share-prints-live-install-command`.

- [`extension-discovery/all-manifest-kinds-from-git-and-path`](../extension-discovery/all-manifest-kinds-from-git-and-path.requirement.spec.md)

- [`extension-discovery/workspace-sources-offer-their-authored-roots`](../extension-discovery/workspace-sources-offer-their-authored-roots.requirement.spec.md)

## Evidence

Process checks using example, snapshot (per-change).

The examples read real workspace files, inspect a real Git remote, and use the production repository finder while comparing the checkout before and after the query.
