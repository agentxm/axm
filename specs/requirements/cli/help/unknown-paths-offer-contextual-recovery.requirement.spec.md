---
type: requirement-spec
id: cli_help_unknown-paths-offer-contextual-recovery
verification:
  - name: "Memory checks in unknown-paths-offer-contextual-recovery.test.ts"
    source: ../../../../apps/cli/src/root/help/unknown-paths-offer-contextual-recovery.test.ts
---

# Unknown help paths offer the nearest command help and topic discovery

## Statement

When a help path does not resolve, AXM shall report not_found and suggest the longest valid canonical command prefix's help, or root help when no prefix resolves, followed by topic discovery.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../../axm.system.spec.md#knowledge-access)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/unknown-paths-offer-contextual-recovery`.

## Evidence

Memory checks using example (per-change).
