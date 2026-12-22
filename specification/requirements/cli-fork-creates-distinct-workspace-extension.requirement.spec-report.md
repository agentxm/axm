---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/fork/creates-distinct-workspace-extension.requirement.spec.md#fork-creates-a-distinct-workspace-extension-while-preserving-its-source"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Fork creates a distinct workspace extension while preserving its source

## Statement

When a person forks one managed AXM extension, AXM shall preserve the source and all payload bytes except the source's root CHANGELOG.md, which the fork leaves out and reports unless the manifest names it as content, while creating a workspace-authored extension of the same type under the requested identity, initially disabled unless activation is requested or already configured.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

Forks made by earlier CLIs keep their source's root CHANGELOG.md, so their version history still describes the source's releases.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `cli/fork/creates-distinct-workspace-extension`.

- Supersedes `cli/fork/creates-distinct-workspace-package`.

- [`packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts`](<../../packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts>)

- [`apps/cli/src/root/fork/command.ts`](<../../apps/cli/src/root/fork/command.ts>)

## Evidence

Platform checks using example, decision-table (per-change).

Forking is a decision of the authoring use case: it reads a real package from a real directory and publishes a real canonical package, so a temporary project workspace observes every byte the operation copied, rewrote, and left alone.

The public grammar creates extensions on disk, selects exact candidates in two-extension directories, and preserves authored bytes when imported, forked, or refused.

## Verification

- [Acceptance platform checks in creates-distinct-workspace-extension.test.ts](<../../packages/core/workspace-features/src/authoring/fork/creates-distinct-workspace-extension.test.ts>)
- [Additional process checks in workspace-authoring-observations.e2e.test.ts](<../../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/fork/creates-distinct-workspace-extension.requirement.spec.md#fork-creates-a-distinct-workspace-extension-while-preserving-its-source>)
