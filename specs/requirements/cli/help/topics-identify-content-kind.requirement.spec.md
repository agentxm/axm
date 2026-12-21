---
type: requirement-spec
id: cli_help_topics-identify-content-kind
verification:
  - name: "Memory checks in topics-identify-content-kind.test.ts"
    source: ../../../../apps/cli/src/root/help/topics-identify-content-kind.test.ts
---

# Machine topic help identifies text and structured JSON schemas

## Statement

AXM topic discovery shall identify each topic's content kind, and topic results shall carry Markdown as text or a JSON Schema as an object discriminated by that kind.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Knowledge access](../../../axm.system.spec.md#knowledge-access)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/topics-identify-content-kind`.

## Evidence

Memory checks using model, example (per-change).
