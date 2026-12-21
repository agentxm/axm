---
type: requirement-spec
id: cli_help_schema-topics-return-json
verification:
  - name: "Process checks in schema-topics-return-json.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/help/schema-topics-return-json.e2e.test.ts
---

# Schema topics expose the published JSON schema

## Statement

When a schema help topic is requested, AXM shall return the published schema as parseable JSON, directly in ordinary output and as a structured schema object in a json-schema topic result in machine output.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/schema-topics-return-json`.

- [`apps/cli/help/README.md`](../../../../apps/cli/help/README.md)

- `apps/cli/src/root/help/command.test.ts`

## Evidence

Process checks using contract, decision-table (per-change).

Actual CLI output is decoded and compared with the published schema artifacts, detecting Markdown wrapping or unrelated schema content.
