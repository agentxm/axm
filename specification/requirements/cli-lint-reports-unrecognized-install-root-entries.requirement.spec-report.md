---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-unrecognized-install-root-entries.requirement.spec.md#lint-reports-unrecognized-install-root-entries"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint reports unrecognized install root entries

## Statement

When the install root holds an entry that is neither an installed extension nor AXM staging, lint shall report one warning per such entry under workspace/install-root-entries-recognized stating its path, scope, and entry kind, and shall not change the entry.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-unrecognized-install-root-entries`.

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using example, decision-table (per-change).

Entry kinds (file, directory, symbolic link) and AXM staging names are observed from a real install root on disk.

## Verification

- [Acceptance platform checks in reports-unrecognized-install-root-entries.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/reports-unrecognized-install-root-entries.test.ts>)
- [Additional process checks in leftover-installed-extensions.e2e.test.ts](<../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-unrecognized-install-root-entries.requirement.spec.md#lint-reports-unrecognized-install-root-entries>)
