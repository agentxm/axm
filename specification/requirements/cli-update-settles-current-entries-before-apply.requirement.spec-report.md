---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/update/settles-current-entries-before-apply.requirement.spec.md#update-reports-unchanged-resolutions-without-inspecting-installed-outputs"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Update reports unchanged resolutions without inspecting installed outputs

## Statement

Update and preview shall settle matching constraints, bindings, accepted identity and dependencies as unchanged without installation, exposure, inspection, repair or repeated install diagnostics, permit HTTP content comparison only when metadata cannot establish identity and never accept incomplete comparisons, report workspace-authoritative entries and pinned selectors as unchanged without claiming installed output, exclude inline MCP connections from package plans, retain selection warnings and refusals and plan material changes with all affected owners and dependencies.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Taking a new revision can change what an agent reads. A person needs to distinguish an available change from an accepted one.

### Origin

Established as `cli/update/settles-current-entries-before-apply`.

- [`cli/update/advances-resolution-within-intent`](<cli-update-advances-resolution-within-intent.requirement.spec-report.md>)
- Supersedes `workspace/reconciliation/settled-installs-agree-with-install-preflight`.

## Evidence

Platform checks using example (per-change).

Production lifecycle, acquisition and settlement services read and mutate a native temporary workspace installed from a file Registry, a locally served Git repository and an in-memory HTTP client; accepted rows, canonical packages and native projections are observed on disk.

## Verification

- [Platform checks in settles-current-entries-before-apply.test.ts](<../../packages/core/workspace-features/src/lifecycle/update/settles-current-entries-before-apply.test.ts>)

---

[View source](<../../specs/requirements/cli/update/settles-current-entries-before-apply.requirement.spec.md#update-reports-unchanged-resolutions-without-inspecting-installed-outputs>)
