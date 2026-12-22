---
type: requirement-spec
id: cli_check_local-evidence-matches-authority
verification:
  - name: "Platform checks in local-evidence-matches-authority.test.ts"
    source: ../../../../packages/core/workspace-features/src/inspection/check/local-evidence-matches-authority.test.ts
---

# Local check evidence follows package and contributor authority

## Statement

Local checks shall recognize readable portable SKILL.md content without requiring an AXM manifest, join shared-output contributors to their unambiguous desired extension identities across workspace and acquired authorities, and exclude unrelated directories that have no package manifest. A configured extension whose content is missing shall remain incomplete. Catalog advisories about shared reader roots shall not reduce otherwise complete observation coverage.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

Users need to distinguish the condition of their installed material from the ability to reach its source.

### Origin

Established as `cli/check/local-evidence-matches-authority`.

- [`cli/check/includes-required-contributors`](includes-required-contributors.requirement.spec.md)

- [`cli/check/verdict-requires-complete-selected-evidence`](verdict-requires-complete-selected-evidence.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

Production installation, inspection and checks share native temporary workspaces and a deterministic file Registry.
