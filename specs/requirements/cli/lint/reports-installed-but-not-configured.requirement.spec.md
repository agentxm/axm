---
type: requirement-spec
id: cli_lint_reports-installed-but-not-configured
verification:
  - name: "Acceptance platform checks in reports-installed-but-not-configured.test.ts"
    source: ../../../../packages/core/workspace-features/src/linting/catalog/workspace/reports-installed-but-not-configured.test.ts
  - name: "Additional process checks in leftover-installed-extensions.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts
---

# Lint reports installed extensions that are not configured

## Statement

When an extension proven by accepted metadata in the install root is reached by no desired route, lint shall report one warning per such extension under workspace/installed-but-not-configured stating its identity, type, scope, canonical path, source directory, and whether a lock row exists, as facts without commands.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-installed-but-not-configured`.

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using example, decision-table (per-change).

Leftovers are decided from a real install root, lockfile, and settings on disk; production lint observes them without mutating the workspace.
