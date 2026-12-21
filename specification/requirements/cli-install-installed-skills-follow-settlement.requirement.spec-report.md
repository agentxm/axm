---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/installed-skills-follow-settlement.requirement.spec.md#install-observations-follow-committed-fresh-skill-acquisitions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Install observations follow committed fresh skill acquisitions

## Statement

An explicit skill install shall expose one neutral observation per freshly acquired skill only after committed settlement with usable native output; preview, unchanged reapplication, repair, rollback, cancellation, and bootstrap shall expose none.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/installed-skills-follow-settlement`.

- [`cli/install/apply-realizes-the-previewed-closure`](<cli-install-apply-realizes-the-previewed-closure.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in installed-skills-follow-settlement.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/installed-skills-follow-settlement.test.ts>)

---

[View source](<../../specs/requirements/cli/install/installed-skills-follow-settlement.requirement.spec.md#install-observations-follow-committed-fresh-skill-acquisitions>)
