---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/dependency-inclusion-adds-only-authored-pack-members.requirement.spec.md#pack-dependency-inclusion-adds-only-workspace-authored-members"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Pack dependency inclusion adds only workspace-authored members

## Statement

For a selected pack, publish shall add its workspace-authored dependencies only when dependency inclusion is explicitly requested, retain external dependencies as Registry references, and leave unrelated authored extensions outside the selection.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/dependency-inclusion-adds-only-authored-pack-members`.

- [`apps/cli/help/topics/publish.md`](<../../apps/cli/help/topics/publish.md>)

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

## Evidence

Platform checks using decision-table, example (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in dependency-inclusion-adds-only-authored-pack-members.test.ts](<../../packages/core/workspace-features/src/publishing/selection/dependency-inclusion-adds-only-authored-pack-members.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/dependency-inclusion-adds-only-authored-pack-members.requirement.spec.md#pack-dependency-inclusion-adds-only-workspace-authored-members>)
