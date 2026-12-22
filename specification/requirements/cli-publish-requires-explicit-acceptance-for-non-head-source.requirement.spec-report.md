---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/requires-explicit-acceptance-for-non-head-source.requirement.spec.md#publish-requires-explicit-acceptance-when-archive-content-differs-from-git-head"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Publish requires explicit acceptance when archive content differs from Git HEAD

## Statement

When an extension's archive differs from Git HEAD or the repository has no HEAD, publish shall block that extension and name --accept-warnings as the required override until it is given, while an archive matching HEAD, outside Git, or differing only in excluded paths shall publish without acceptance; and each outcome shall report the comparison basis, its status, the HEAD revision when one exists, and the material differences and their count, while an outcome for an extension outside Git shall carry no source-state report.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

The Git comparison AXM performs reports added, deleted, and modified paths accurately relative to HEAD; every scenario substitutes the comparison outcome rather than running Git.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/requires-explicit-acceptance-for-non-head-source`.

- Supersedes `cli/publish/outcomes-report-source-state`.

## Evidence

Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.

Platform checks using decision-table, example, contract (per-change).

Production publishing reads authored extensions from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.

## Verification

- [Acceptance platform checks in requires-explicit-acceptance-for-non-head-source.test.ts](<../../packages/core/workspace-features/src/publishing/source-state/requires-explicit-acceptance-for-non-head-source.test.ts>)
- [Additional process checks in skills.e2e.test.ts](<../../apps/cli-e2e/src/skills.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/requires-explicit-acceptance-for-non-head-source.requirement.spec.md#publish-requires-explicit-acceptance-when-archive-content-differs-from-git-head>)
