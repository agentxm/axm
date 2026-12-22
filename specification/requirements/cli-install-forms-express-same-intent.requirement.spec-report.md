---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install-forms-express-same-intent.requirement.spec.md#root-install-and-the-type-command-express-the-same-durable-intent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Root install and the type command express the same durable intent

## Statement

When the same extension is installed, and then reinstalled at the same constraint, through the root install form and through its type-specific install form, both forms shall produce identical workspace configuration, identical canonical content, identical agent projections, and the same reported outcome.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/install-forms-express-same-intent`.

- [`cli/install/reinstall-is-idempotent`](<cli-install-reinstall-is-idempotent.requirement.spec-report.md>)
- Supersedes `cli/install/root-and-type-forms-express-same-intent`.

## Evidence

Platform checks using model (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.

## Verification

- [Acceptance platform checks in install-forms-express-same-intent.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/install-forms-express-same-intent.test.ts>)
- [Additional process checks in workspace-authoring-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/install-forms-express-same-intent.requirement.spec.md#root-install-and-the-type-command-express-the-same-durable-intent>)
