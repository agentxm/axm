---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/lint/reports-undeclared-authored-extensions.requirement.spec.md#lint-reports-authored-extensions-that-are-not-declared"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Lint reports authored extensions that are not declared

## Statement

When a project workspace's standard authoring folder for an extension type holds an extension whose valid manifest matches its path identity and settings hold no declaration for it, enabled or disabled, lint shall report one warning under workspace/authored-extension-declared stating its identity, type, authoring path, and manifest version, shall not report that extension under workspace/managed-file-unowned, shall not report a lookalike with a missing, invalid, or mismatched manifest as undeclared, and lint --fix shall not add a declaration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A finding is useful when it identifies the responsible input and a bounded correction without treating an unrelated failure as a defect in that input.

### Origin

Established as `cli/lint/reports-undeclared-authored-extensions`.

- Supersedes `cli/lint/reports-undeclared-authored-packages`.

- [`cli/lint/authored-skills-are-not-agent-output`](<cli-lint-authored-skills-are-not-agent-output.requirement.spec-report.md>)

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using example, decision-table (per-change).

Authored extensions, their manifests, and settings are real files; production lint and lint --fix observe them and the settings document on disk.

## Verification

- [Acceptance platform checks in reports-undeclared-authored-extensions.test.ts](<../../packages/core/workspace-features/src/linting/catalog/workspace/reports-undeclared-authored-extensions.test.ts>)
- [Additional process checks in leftover-installed-extensions.e2e.test.ts](<../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/lint/reports-undeclared-authored-extensions.requirement.spec.md#lint-reports-authored-extensions-that-are-not-declared>)
