---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/skills/acquisition/plugin-marketplaces-select-local-members.requirement.spec.md#local-plugin-marketplace-members-retain-their-dialects-selection-rules"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local plugin marketplace members retain their dialect's selection rules

## Statement

AXM shall discover local members of supported Claude, Codex, and Cursor marketplaces within the source boundary, retain each member's package root independently from its selected skill paths, and record the marketplace declaration separately from upstream payloads. Claude root marketplace selections shall suppress default skill discovery, ordinary Claude additions shall augment it, and Cursor manifest declarations shall override marketplace fields and default discovery. Conflicting Claude strict declarations, malformed local source declarations, escaping local members, and Cursor marketplace manifests larger than 10 MB shall be refused. Unselected remote entries shall not trigger acquisition; a request naming such an unsupported entry shall explain how to install its source directly.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `skills/acquisition/plugin-marketplaces-select-local-members`.

## Evidence

Platform checks using example, decision-table (per-change).

Real directories and links establish package containment and source-relative selection through the public discovery API.

## Verification

- [Platform checks in plugin-marketplaces-select-local-members.test.ts](<../../packages/core/workspace-kernel/src/sources/plugin-marketplaces-select-local-members.test.ts>)

---

[View source](<../../specs/requirements/skills/acquisition/plugin-marketplaces-select-local-members.requirement.spec.md#local-plugin-marketplace-members-retain-their-dialects-selection-rules>)
