---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/check/local-evidence-matches-authority.requirement.spec.md#local-check-evidence-follows-package-and-contributor-authority"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local check evidence follows package and contributor authority

## Statement

Local checks shall recognize readable portable SKILL.md content without requiring an AXM manifest, join shared-output contributors to their unambiguous desired extension identities across workspace and acquired authorities, and exclude unrelated directories that have no package manifest. A configured extension whose content is missing shall remain incomplete. Catalog advisories about shared reader roots shall not reduce otherwise complete observation coverage.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/local-evidence-matches-authority`.

- [`cli/check/includes-required-contributors`](<cli-check-includes-required-contributors.requirement.spec-report.md>)

- [`cli/check/verdict-requires-complete-selected-evidence`](<cli-check-verdict-requires-complete-selected-evidence.requirement.spec-report.md>)

## Evidence

Platform checks using example (per-change).

Production installation, inspection and checks share native temporary workspaces and a deterministic file Registry.

## Verification

- [Platform checks in local-evidence-matches-authority.test.ts](<../../packages/core/workspace-features/src/inspection/check/local-evidence-matches-authority.test.ts>)

---

[View source](<../../specs/requirements/cli/check/local-evidence-matches-authority.requirement.spec.md#local-check-evidence-follows-package-and-contributor-authority>)
