---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/archives-satisfy-distribution-contract.requirement.spec.md#publication-refuses-incomplete-or-unsafe-archives"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication refuses incomplete or unsafe archives

## Statement

Before uploading an extension, publish shall reject an archive that omits a required package file includes a node_modules entry or .env file, or retains a link to excluded content, identify the invalid path, and give removal guidance for unsafe entries.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/archives-satisfy-distribution-contract`.

- [`apps/cli/src/root/publish/command.test.ts`](<../../apps/cli/src/root/publish/command.test.ts>)

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in archives-satisfy-distribution-contract.test.ts](<../../packages/core/workspace-features/src/publishing/archive/archives-satisfy-distribution-contract.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/archives-satisfy-distribution-contract.requirement.spec.md#publication-refuses-incomplete-or-unsafe-archives>)
