---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/discover/identifies-local-only-recommendations.requirement.spec.md#discover-identifies-local-recommendations-when-registry-lookup-fails"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Discover identifies local recommendations when Registry lookup fails

## Statement

When the Registry cannot supply companion recommendations, AXM shall retain valid package-declared recommendations and explicitly report that Registry results are unavailable.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/discover/identifies-local-only-recommendations`.

- `apps/cli/src/root/discover/handler.test.ts`

- [`packages/core/workspace-features/src/discovery/discover.ts`](<../../packages/core/workspace-features/src/discovery/discover.ts>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in identifies-local-only-recommendations.test.ts](<../../packages/core/workspace-features/src/discovery/discover/identifies-local-only-recommendations.test.ts>)

---

[View source](<../../specs/requirements/cli/discover/identifies-local-only-recommendations.requirement.spec.md#discover-identifies-local-recommendations-when-registry-lookup-fails>)
