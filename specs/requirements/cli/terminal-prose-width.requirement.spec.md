---
type: requirement-spec
id: cli_terminal-prose-width
verification:
  - name: "Memory checks in terminal-prose-width.test.ts"
    source: ../../../apps/cli/src/screen/terminal-prose-width.test.ts
---

# Explanations stay readable on wide terminals

## Statement

AXM shall wrap human result prose within the smaller of the terminal width and 96 display cells, preserving copyable values whole and leaving redirected output at natural width.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/terminal-prose-width`.

- [`cli/non-tty-output-is-plain-and-unpadded`](non-tty-output-is-plain-and-unpadded.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

The formatted lines expose the display width and content at each destination.
