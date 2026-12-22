---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/discover/reports-companions-for-detected-dependencies.requirement.spec.md#discover-reports-companions-for-actual-project-dependencies"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Discover reports companions for actual project dependencies

## Statement

When discovering companion extensions, AXM shall report Registry recommendations only for dependencies detected in the selected project, using observed installed identity, version, and metadata location for npm dependencies including ranges, aliases, linked workspace packages, local packages, and hoisted installations, preserving declaration provenance and the Registry-provided attestation information.

Before workspace setup, discovery shall inspect direct installed dependencies at the selected project and report package content independently from publisher recommendations and canonical Registry evidence. For npm this includes a root Skill and immediate Skill directories in `skills`, `dist/skills` and `.agents/skills`. A package declaration may identify an exact directory containing a bare Skill of the matching name or a manifest of the matching kind, owner and name. Distinct instances, paths, conflicting claims and dependency keys shall remain distinguishable. Only a resolved choice offers preview arguments. Unavailable or unsafe content and failed lookups shall identify incomplete coverage without hiding independent results.

Discovery shall neither modify the workspace nor execute package code. Without a Registry recommendation or explicit Community request, finding content shall cause no remote lookup. Community requests shall resolve the requested installed dependency before sending its identity and release, once per distinct query. Only Registry declarations may accompany the request. Only a confirmed reciprocal canonical match covering that release shall be Official. Human and structured output shall agree on evidence, actions, coverage and counts.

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

The process check packs a library, installs it under an alias and follows a preview from the decoded discovery report.

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Acceptance platform checks in reports-companions-for-detected-dependencies.test.ts](<../../packages/core/workspace-features/src/discovery/discover/reports-companions-for-detected-dependencies.test.ts>)
- [Additional platform checks in embedded.test.ts](<../../packages/core/workspace-features/src/discovery/discover/embedded.test.ts>)
- [Additional platform checks in community.test.ts](<../../packages/core/workspace-features/src/discovery/discover/community.test.ts>)
- [Additional process checks in embedded-extensions.e2e.test.ts](<../../apps/cli-e2e/src/embedded-extensions.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/discover/reports-companions-for-detected-dependencies.requirement.spec.md#discover-reports-companions-for-actual-project-dependencies>)
