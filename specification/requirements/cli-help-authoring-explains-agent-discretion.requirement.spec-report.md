---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/authoring-explains-agent-discretion.requirement.spec.md#authoring-help-explains-when-to-leave-the-method-open"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authoring help explains when to leave the method open

## Statement

The authoring help topic shall explain when a method matters to the requested result and when it can be offered as an example, with an optional route to the canonical engineering principle.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/authoring-explains-agent-discretion`.

## Evidence

Repository checks using example (per-change).

The bundled authoring topic contains the advice and the discovery route that ship with the CLI.

## Verification

- [Repository checks in authoring-explains-agent-discretion.test.ts](<../../apps/cli/src/root/help/authoring-explains-agent-discretion.test.ts>)

---

[View source](<../../specs/requirements/cli/help/authoring-explains-agent-discretion.requirement.spec.md#authoring-help-explains-when-to-leave-the-method-open>)
