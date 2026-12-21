---
type: requirement-spec
id: cli_help_projection-guidance-names-fork-or-source
verification:
  - name: "Memory checks in projection-guidance-names-fork-or-source.test.ts"
    source: ../../../../apps/cli/src/root/help/projection-guidance-names-fork-or-source.test.ts
---

# Projection help points to an editable source or to the fork command

## Statement

AXM help for generated projections shall direct edits to the source of a workspace-authored extension and, for an acquired extension, shall mark its content immutable and point to axm fork, because projected files carry no guidance of their own.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)
- [Knowledge access](../../../axm.system.spec.md#knowledge-access)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/projection-guidance-names-fork-or-source`.

## Evidence

Memory checks using example (per-change).

The guidance a person reads is the bundled help topic text; reading that text directly shows exactly what the operator sees, without rendering a projection.
