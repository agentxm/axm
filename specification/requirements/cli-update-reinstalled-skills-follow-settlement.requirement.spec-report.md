---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/reinstalled-skills-follow-settlement.requirement.spec.md#reinstall-observations-follow-committed-fresh-skill-acquisitions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Reinstall observations follow committed fresh skill acquisitions

## Statement

An update with --reinstall shall expose one neutral observation marked as reinstall for each freshly reacquired skill only after committed settlement with usable native output; preview, unchanged reapplication, rollback, and interruption shall expose none.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/reinstalled-skills-follow-settlement`.

- [`cli/install/installed-skills-follow-settlement`](<cli-install-installed-skills-follow-settlement.requirement.spec-report.md>)

- [`cli/update/reinstall-reacquires-accepted-content`](<cli-update-reinstall-reacquires-accepted-content.requirement.spec-report.md>)

## Evidence

Platform checks using example, decision-table (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in reinstalled-skills-follow-settlement.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/reinstalled-skills-follow-settlement.test.ts>)

---

[View source](<../../specs/requirements/cli/update/reinstalled-skills-follow-settlement.requirement.spec.md#reinstall-observations-follow-committed-fresh-skill-acquisitions>)
