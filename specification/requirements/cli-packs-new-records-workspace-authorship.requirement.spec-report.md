---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/packs/new/records-workspace-authorship.requirement.spec.md#creating-a-pack-records-workspace-authorship-with-an-empty-dependency-graph"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creating a pack records workspace authorship with an empty dependency graph

## Statement

When a person creates a workspace-authored pack, AXM shall record it in workspace settings as workspace authored, write its manifest with an empty dependency graph, and shall not record an accepted resolution for it.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Several packs can refer to the same extension. The effects of a change depend on which references will remain.

### Origin

Established as `cli/packs/new/records-workspace-authorship`.

- Supersedes `cli/packs/authored-packs-expand-membership`.

## Evidence

Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.

Platform checks using example (per-change).

Authorship is settings-authoritative: the declaration, the manifest, and the absence of an accepted resolution are all decided by the creation use case over the workspace-state services.

## Verification

- [Acceptance platform checks in new-pack-records-workspace-authorship.test.ts](<../../packages/core/workspace-features/src/authoring/create/packs/new-pack-records-workspace-authorship.test.ts>)
- [Additional process checks in packs.e2e.test.ts](<../../apps/cli-e2e/src/packs.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/packs/new/records-workspace-authorship.requirement.spec.md#creating-a-pack-records-workspace-authorship-with-an-empty-dependency-graph>)
