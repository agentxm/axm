---
type: requirement-spec
id: extensions_hooks_resolve-typed-consumer-configuration
verification:
  - name: "Acceptance memory checks in configuration.test.ts"
    source: ../../../../packages/core/extension-model/src/unstable/hooks/configuration.test.ts
  - name: "Additional process checks in workspace-hook-observations.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts
---

# Hook configuration preserves typed values and symbolic secrets

## Statement

AXM shall validate Hook consumer configuration against author declarations, apply explicit consumer values before defaults without modifying package source, reject unknown keys and missing required or invalid values, and preserve secret values exclusively as symbolic environment references without resolving them.

## Applies to

**Targets:** [Extension Model](../../../../packages/core/extension-model/specs/extension-model.component.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `extensions/hooks/resolve-typed-consumer-configuration`.

## Evidence

Memory checks using example, decision-table (per-change).

The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.
