---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/install/preserves-unrelated-and-unowned-state.requirement.spec.md#install-leaves-unrelated-configuration-and-unowned-content-untouched"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Install leaves unrelated configuration and unowned content untouched

## Statement

When an extension is installed, the install shall leave hand-authored content in agent directories and unrelated project files byte-for-byte intact and shall preserve every unrelated setting while adding the new declaration.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Less unapproved change](<../jobs/limit-the-consequences-of-delegation.job.spec-report.md#less-unapproved-change>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A single choice can affect settings, acquired content and several agents at once. The person accepting that choice needs to know what will survive it.

### Origin

Established as `cli/install/preserves-unrelated-and-unowned-state`.

## Evidence

Platform checks using example (per-change).

Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.

## Verification

- [Platform checks in preserves-unrelated-and-unowned-state.test.ts](<../../packages/core/workspace-features/src/lifecycle/install/preserves-unrelated-and-unowned-state.test.ts>)

## Related specifications

**Feature**

- [Review and install extensions](<../features/review-and-install-extensions.feature.spec-report.md>)

---

[View source](<../../specs/requirements/cli/install/preserves-unrelated-and-unowned-state.requirement.spec.md#install-leaves-unrelated-configuration-and-unowned-content-untouched>)
