---
type: requirement-spec
id: cli_list_assesses-advertised-git-revisions
verification:
  - name: "Acceptance platform checks in assesses-advertised-git-revisions.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/extension-list/assesses-advertised-git-revisions.test.ts
  - name: "Additional process checks in update-source-selection.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/update-source-selection.e2e.test.ts
---

# Git currency compares advertised branch tips without acquiring content

## Statement

When checking Git currency, AXM shall report movement of the selected branch or default HEAD by comparing its advertised commit with the accepted commit, even when a package tree is unchanged. This describes a resolution change only. Tags and commits remain pinned. An unavailable or unadvertised branch shall leave currency unknown. Inspection shall not check out package content.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A person deciding what to change needs to distinguish declarations, available content and actual agent use.

### Origin

Established as `cli/list/assesses-advertised-git-revisions`.

- [`cli/update/advances-resolution-within-intent`](../update/advances-resolution-within-intent.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

A real local Git daemon advertises distinct branches, package trees and a tag to the production Git transport.

Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.
