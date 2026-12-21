---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/preserves-undeclared-authored-extensions.requirement.spec.md#sync-leaves-undeclared-authored-extensions-alone"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Sync leaves undeclared authored extensions alone

## Statement

When an authoring root holds an authored extension or authored lookalike that no workspace declaration names, sync shall not project, remove, or rewrite it and shall not count it as unconverged.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/preserves-undeclared-authored-extensions`.

- Supersedes `cli/sync/preserves-undeclared-authored-packages`.

- [`cli/sync/realizes-desired-state`](<cli-sync-realizes-desired-state.requirement.spec-report.md>)

## Evidence

Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.

Platform checks using example (per-change).

Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.

## Verification

- [Acceptance platform checks in preserves-undeclared-authored-extensions.test.ts](<../../packages/core/workspace-features/src/sync/preserves-undeclared-authored-extensions.test.ts>)
- [Additional process checks in leftover-installed-extensions.e2e.test.ts](<../../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/preserves-undeclared-authored-extensions.requirement.spec.md#sync-leaves-undeclared-authored-extensions-alone>)
