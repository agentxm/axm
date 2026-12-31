---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/migrate/acts-on-deprecation.requirement.spec.md#migrate-replaces-or-removes-a-deprecated-installed-extension"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Migrate replaces or removes a deprecated installed extension

## Statement

Migration shall plan selected Registry replacements and removals together, automatically replace only enabled superseded sources with available same-type or cross-type successors and remove obsolete sources, leave manual choices and Pack-owned members unchanged in automatic batches, and refuse those targets individually.

When the available successor already has an independent, enabled, usable installation from the same Registry, migration shall preserve that installation and recommend removing only the superseded source. The same batch shall not remove a successor it relies on.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A workspace can contain material from several owners. A file’s presence alone cannot establish the user’s choice or permission.

### Origin

Established as `cli/migrate/acts-on-deprecation`.

## Evidence

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in migrate-deprecated.migration.test.ts](<../../packages/core/workspace-features/src/lifecycle/migrate-deprecated.migration.test.ts>)

---

[View source](<../../specs/requirements/cli/migrate/acts-on-deprecation.requirement.spec.md#migrate-replaces-or-removes-a-deprecated-installed-extension>)
