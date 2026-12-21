---
type: requirement-spec
id: cli_help_topic-links-preserve-context
verification:
  - name: "Memory checks in learn-more.test.ts"
    source: ../../../../apps/cli/src/learn-more.test.ts
---

# Topic links keep canonical destinations and contextual explanations

## Statement

The help index shall use the canonical topic registry descriptions without terminal periods. Commands shall own contextual Learn More explanations rather than copy index descriptions. Every topic destination shall exist, and a command with a matching topic shall link to it. Human result suggestions shall retain the Next label.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../../axm.system.spec.md#knowledge-access)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/topic-links-preserve-context`.

- [`cli/command-help-is-complete`](../command-help-is-complete.requirement.spec.md)

## Evidence

Memory checks using contract, example (per-change).
