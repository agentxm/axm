---
type: requirement-spec
id: cli_sync_check-requires-preview
verification:
  - name: "Memory checks in check-requires-preview.test.ts"
    source: ../../../../apps/cli/src/root/sync/check-requires-preview.test.ts
---

# A sync check requires preview mode

## Statement

When sync is invoked with --fail-on-change without --preview, AXM shall reject the invocation as a usage error naming the supported spelling, before applying any workspace change.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/check-requires-preview`.

- [`apps/cli/src/root/sync/handler.ts`](../../../../apps/cli/src/root/sync/handler.ts)

## Evidence

Memory checks using example (per-change).

The refusal is a grammar decision the adapter makes before any parser-independent workspace work begins; the exit status it maps to is owned by cli/exit-codes-match-published-reference and the machine envelope by cli/machine-errors-use-the-stable-envelope.
