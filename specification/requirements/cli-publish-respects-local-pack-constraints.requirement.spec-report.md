---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/respects-local-pack-constraints.requirement.spec.md#publication-respects-workspace-pack-constraints"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication respects workspace pack constraints

## Statement

When an authored member selected for publication is excluded by a workspace-authored pack constraint, publish shall reject it in preview and apply, name the member and the conflicting pack constraint, and offer the repair that edits that pack's constraint, while a member version the Registry already has remains a successful skip that blocks no other upload.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/respects-local-pack-constraints`.

- [`apps/cli/src/root/publish/command.test.ts`](<../../apps/cli/src/root/publish/command.test.ts>)

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

A member constrained by an acquired pack, whose authority is the Registry rather than this workspace, is not exercised; the statement was narrowed to the authored-pack repair the examples establish. To close this gap, a row selects a member constrained by an acquired pack, states the repair that refusal offers, and the statement is widened back to every pack authority.

## Verification

- [Platform checks in respects-local-pack-constraints.test.ts](<../../packages/core/workspace-features/src/publishing/preflight/respects-local-pack-constraints.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/respects-local-pack-constraints.requirement.spec.md#publication-respects-workspace-pack-constraints>)
