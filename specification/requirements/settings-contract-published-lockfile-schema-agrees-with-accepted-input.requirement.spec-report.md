---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/settings-contract/published-lockfile-schema-agrees-with-accepted-input.requirement.spec.md#the-published-lockfile-schema-describes-representable-accepted-input-constraints"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The published lockfile schema describes representable accepted-input constraints

## Statement

The published lockfile JSON Schema shall agree with the CLI on supported version, required and forbidden fields, source-family structures, canonical identifier and digest patterns, binding names, and representable path constraints. Its descriptions shall distinguish CLI-only graph, domain-parser, and TOML-type validation; schema success alone shall not assert a valid accepted-resolution graph.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

The schema documents shipped as package site content are the same documents published at the public schema URLs that editors and automation fetch.

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `settings-contract/published-lockfile-schema-agrees-with-accepted-input`.

- Supersedes `settings-contract/published-schemas-agree-with-accepted-input`.

## Evidence

Memory checks using contract, example, decision-table (per-change).

## Verification

- [Memory checks in published-lockfile-schema-agrees-with-accepted-input.test.ts](<../../apps/cli/src/published-schemas/published-lockfile-schema-agrees-with-accepted-input.test.ts>)

---

[View source](<../../specs/requirements/settings-contract/published-lockfile-schema-agrees-with-accepted-input.requirement.spec.md#the-published-lockfile-schema-describes-representable-accepted-input-constraints>)
