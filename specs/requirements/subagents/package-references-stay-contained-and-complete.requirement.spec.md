---
type: requirement-spec
id: subagents_package-references-stay-contained-and-complete
quality_attributes: [security]
verification:
  - name: "Platform checks in subagent-package-boundary.test.ts"
    source: ../../../packages/core/extension-content/src/content/subagent-package-boundary.test.ts
---

# Every subagent implementation source remains inside its complete package

## Statement

AXM shall validate every declared subagent source as a contained regular file, reject escaped and missing sources, and require all sources to survive publication filtering even when an implementation is not selected for the current workspace.

## Applies to

**Targets:** [Extension Content](../../../packages/core/extension-content/specs/extension-content.component.spec.md)

## Supports

- [Agent interoperability](../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `subagents/package-references-stay-contained-and-complete`.

## Evidence

Platform checks using example (per-change).

Real filesystem resolution proves symlink containment and regular-file requirements; filtered archive entries prove publication completeness.
