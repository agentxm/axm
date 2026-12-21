---
type: requirement-spec
id: cli_help_authoring-explains-agent-discretion
verification:
  - name: "Repository checks in authoring-explains-agent-discretion.test.ts"
    source: ../../../../apps/cli/src/root/help/authoring-explains-agent-discretion.test.ts
---

# Authoring help explains when to leave the method open

## Statement

The authoring help topic shall explain when a method matters to the requested result and when it can be offered as an example, with an optional route to the canonical engineering principle.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Knowledge access](../../../axm.system.spec.md#knowledge-access)
- [Agent interoperability](../../../axm.system.spec.md#agent-interoperability)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/authoring-explains-agent-discretion`.

## Evidence

Repository checks using example (per-change).

The bundled authoring topic contains the advice and the discovery route that ship with the CLI.
