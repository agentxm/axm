---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/discover/reports-companions-for-detected-dependencies.requirement.spec.md#discover-reports-companions-for-actual-project-dependencies"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Discover reports companions for actual project dependencies

## Statement

When discovering companion extensions, AXM shall report Registry recommendations only for dependencies detected in the selected project, using observed installed identity, version, and metadata location for npm dependencies including ranges, aliases, linked workspace packages, local packages, and hoisted installations, preserving declaration provenance and the Registry-provided attestation information.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/discover/reports-companions-for-detected-dependencies`.

- `apps/cli/src/root/discover/handler.test.ts`

- `packages/core/workspace-features/src/discovery/discover.test.ts`

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in reports-companions-for-detected-dependencies.test.ts](<../../packages/core/workspace-features/src/discovery/discover/reports-companions-for-detected-dependencies.test.ts>)

---

[View source](<../../specs/requirements/cli/discover/reports-companions-for-detected-dependencies.requirement.spec.md#discover-reports-companions-for-actual-project-dependencies>)
