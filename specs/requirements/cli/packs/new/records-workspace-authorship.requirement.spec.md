---
type: requirement-spec
id: cli_packs_new_records-workspace-authorship
verification:
  - name: "Acceptance platform checks in new-pack-records-workspace-authorship.test.ts"
    source: ../../../../../packages/core/workspace-features/src/authoring/create/packs/new-pack-records-workspace-authorship.test.ts
  - name: "Additional process checks in packs.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/packs.e2e.test.ts
---

# Creating a pack records workspace authorship with an empty dependency graph

## Statement

When a person creates a workspace-authored pack, AXM shall record it in workspace settings as workspace authored, write its manifest with an empty dependency graph, and shall not record an accepted resolution for it.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Authoring and creation](../../../../axm.system.spec.md#authoring-and-creation)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/new/records-workspace-authorship`.

- Supersedes `cli/packs/authored-packs-expand-membership`.

## Evidence

Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.

Platform checks using example (per-change).

Authorship is settings-authoritative: the declaration, the manifest, and the absence of an accepted resolution are all decided by the creation use case over the workspace-state services.
