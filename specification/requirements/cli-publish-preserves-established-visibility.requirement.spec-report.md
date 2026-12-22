---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/preserves-established-visibility.requirement.spec.md#publishing-preserves-established-extension-visibility"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publishing preserves established extension visibility

## Statement

Publish shall apply an explicit visibility request only when establishing a new extension, preserve existing extension visibility when adding a version or skipping an already published one, and report which visibility was established or preserved.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/preserves-established-visibility`.

- [`apps/cli/src/root/publish/command.test.ts`](<../../apps/cli/src/root/publish/command.test.ts>)

- [`apps/cli/src/root/publish/command.ts`](<../../apps/cli/src/root/publish/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Platform checks in preserves-established-visibility.test.ts](<../../packages/core/workspace-features/src/publishing/visibility/preserves-established-visibility.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/preserves-established-visibility.requirement.spec.md#publishing-preserves-established-extension-visibility>)
