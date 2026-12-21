---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-installed-but-not-configured.requirement.spec.md#lint-reports-installed-extensions-that-are-not-configured"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint reports installed extensions that are not configured

## Statement

When an extension proven by accepted metadata in the install root is reached by no desired route, lint shall report one warning per such extension under workspace/installed-but-not-configured stating its identity, type, scope, canonical path, source directory, and whether a lock row exists, as facts without commands.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-installed-but-not-configured`.

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using example, decision-table (per-change).

Leftovers are decided from a real install root, lockfile, and settings on disk; production lint observes them without mutating the workspace.

## Verification

- [Acceptance platform checks in reports-installed-but-not-configured.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/reports-installed-but-not-configured.test.ts>)
- [Additional process checks in leftover-installed-extensions.e2e.test.ts](<../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-installed-but-not-configured.requirement.spec.md#lint-reports-installed-extensions-that-are-not-configured>)
