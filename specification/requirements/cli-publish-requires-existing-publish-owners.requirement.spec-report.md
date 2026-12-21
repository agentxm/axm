---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/requires-existing-publish-owners.requirement.spec.md#publication-requires-an-existing-owner"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publication requires an existing owner

## Statement

Before remotely publishing a selected extension, AXM shall require its owner to exist and, when an owner is absent, reject publication without uploading and provide the organization creation route.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/requires-existing-publish-owners`.

- [`apps/cli/src/root/publish/command.test.ts`](<../../apps/cli/src/root/publish/command.test.ts>)

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in requires-existing-publish-owners.test.ts](<../../packages/core/workspace-features/src/publishing/preflight/requires-existing-publish-owners.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/requires-existing-publish-owners.requirement.spec.md#publication-requires-an-existing-owner>)
