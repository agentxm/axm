---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/setup/first-use-plan-and-migration.requirement.spec.md#first-initialization-describes-its-writes-and-preserves-instruction-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# First initialization describes its writes and preserves instruction content

## Statement

First initialization shall describe the same configuration, bundled skill, native targets, instruction choice, migration, retained files, warnings and blockers in human and machine previews before approval, with a blocked preview remaining a successful read-only assessment and offering no apply command, report observed changes after apply, and replace only the regular instruction file used to seed its missing canonical source after verifying identical content, while preserving other instruction files and the Git index; a differing instruction file AXM has no record of writing stops initialization before any write unless replacement is explicit.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/first-use-plan-and-migration`.

## Evidence

Process checks using example (per-change).

The shipped CLI owns the confirmation display, bundled installation, filesystem migration, and resulting report.

## Verification

- [Process checks in init-first-use.e2e.test.ts](<../../apps/cli-e2e/src/init-first-use.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/setup/first-use-plan-and-migration.requirement.spec.md#first-initialization-describes-its-writes-and-preserves-instruction-content>)
