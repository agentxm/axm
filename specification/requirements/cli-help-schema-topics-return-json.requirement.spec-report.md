---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/schema-topics-return-json.requirement.spec.md#schema-topics-expose-the-published-json-schema"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Schema topics expose the published JSON schema

## Statement

When a schema help topic is requested, AXM shall return the published schema as parseable JSON, directly in ordinary output and as a structured schema object in a json-schema topic result in machine output.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/schema-topics-return-json`.

- [`apps/cli/help/README.md`](<../../apps/cli/help/README.md>)

- `apps/cli/src/root/help/command.test.ts`

## Evidence

Process checks using contract, decision-table (per-change).

Actual CLI output is decoded and compared with the published schema artifacts, detecting Markdown wrapping or unrelated schema content.

## Verification

- [Process checks in schema-topics-return-json.e2e.test.ts](<../../apps/cli-e2e/src/help/schema-topics-return-json.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/help/schema-topics-return-json.requirement.spec.md#schema-topics-expose-the-published-json-schema>)
