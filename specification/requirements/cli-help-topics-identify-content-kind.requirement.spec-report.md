---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/topics-identify-content-kind.requirement.spec.md#machine-topic-help-identifies-text-and-structured-json-schemas"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Machine topic help identifies text and structured JSON schemas

## Statement

AXM topic discovery shall identify each topic's content kind, and topic results shall carry Markdown as text or a JSON Schema as an object discriminated by that kind.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Knowledge access](<../goals.md#knowledge-access>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/topics-identify-content-kind`.

## Evidence

Memory checks using model, example (per-change).

## Verification

- [Memory checks in topics-identify-content-kind.test.ts](<../../apps/cli/src/root/help/topics-identify-content-kind.test.ts>)

---

[View source](<../../specs/requirements/cli/help/topics-identify-content-kind.requirement.spec.md#machine-topic-help-identifies-text-and-structured-json-schemas>)
