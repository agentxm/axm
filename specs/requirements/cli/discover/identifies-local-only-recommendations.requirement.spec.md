---
type: requirement-spec
id: cli_discover_identifies-local-only-recommendations
verification:
  - name: "Platform checks in identifies-local-only-recommendations.test.ts"
    source: ../../../../packages/core/workspace-features/src/discovery/discover/identifies-local-only-recommendations.test.ts
---

# Discover identifies local recommendations when Registry lookup fails

## Statement

When the Registry cannot supply companion recommendations, AXM shall retain valid package-declared recommendations and explicitly report that Registry results are unavailable.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/discover/identifies-local-only-recommendations`.

- `apps/cli/src/root/discover/handler.test.ts`

- [`packages/core/workspace-features/src/discovery/discover.ts`](../../../../packages/core/workspace-features/src/discovery/discover.ts)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
