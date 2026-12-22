---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/reports-pack-resolution-differences.requirement.spec.md#publication-reports-differing-workspace-and-consumer-versions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication reports differing workspace and consumer versions

## Statement

When an admitted authored pack has a dependency whose effective Registry version differs from the satisfying version in this workspace, publish shall report both versions and the dependency constraint as a warning with guidance for reconciling the difference, without treating that warning as a publication failure.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/reports-pack-resolution-differences`.

- [`apps/cli/src/root/publish/command.test.ts`](<../../apps/cli/src/root/publish/command.test.ts>)

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in reports-pack-resolution-differences.test.ts](<../../packages/core/workspace-features/src/publishing/preflight/reports-pack-resolution-differences.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/reports-pack-resolution-differences.requirement.spec.md#publication-reports-differing-workspace-and-consumer-versions>)
