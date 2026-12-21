---
type: requirement-spec
id: cli_human-result-spacing
verification:
  - name: "Memory checks in human-result-spacing.test.ts"
    source: ../../../apps/cli/src/screen/human-result-spacing.test.ts
---

# Human results keep related lines together and separate independent groups

## Statement

AXM shall put supporting facts directly below a result headline, keep headings and diagnostics with their details, and separate independent result blocks, diagnostics and next actions with one blank line even when a preview arrives in stages.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/human-result-spacing`.

- [`cli/results-stand-alone-on-stdout`](results-stand-alone-on-stdout.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

Recorded stdout preserves line boundaries across writes from the CLI formatter.
