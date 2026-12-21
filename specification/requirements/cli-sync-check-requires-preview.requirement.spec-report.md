---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/sync/check-requires-preview.requirement.spec.md#a-sync-check-requires-preview-mode"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A sync check requires preview mode

## Statement

When sync is invoked with --fail-on-change without --preview, AXM shall reject the invocation as a usage error naming the supported spelling, before applying any workspace change.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A colleague reproducing a workspace relies on recorded choices even when local files are missing or differ.

### Origin

Established as `cli/sync/check-requires-preview`.

- [`apps/cli/src/root/sync/handler.ts`](<../../apps/cli/src/root/sync/handler.ts>)

## Evidence

Memory checks using example (per-change).

The refusal is a grammar decision the adapter makes before any parser-independent workspace work begins; the exit status it maps to is owned by cli/exit-codes-match-published-reference and the machine envelope by cli/machine-errors-use-the-stable-envelope.

## Verification

- [Memory checks in check-requires-preview.test.ts](<../../apps/cli/src/root/sync/check-requires-preview.test.ts>)

---

[View source](<../../specs/requirements/cli/sync/check-requires-preview.requirement.spec.md#a-sync-check-requires-preview-mode>)
