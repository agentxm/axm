---
type: requirement-spec
id: settings-contract_published-lockfile-schema-agrees-with-accepted-input
verification:
  - name: "Memory checks in published-lockfile-schema-agrees-with-accepted-input.test.ts"
    source: ../../../apps/cli/src/published-schemas/published-lockfile-schema-agrees-with-accepted-input.test.ts
---

# The published lockfile schema describes representable accepted-input constraints

## Statement

The published lockfile JSON Schema shall agree with the CLI on supported version, required and forbidden fields, source-family structures, canonical identifier and digest patterns, binding names, and representable path constraints. Its descriptions shall distinguish CLI-only graph, domain-parser, and TOML-type validation; schema success alone shall not assert a valid accepted-resolution graph.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

The schema documents shipped as package site content are the same documents published at the public schema URLs that editors and automation fetch.

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `settings-contract/published-lockfile-schema-agrees-with-accepted-input`.

- Supersedes `settings-contract/published-schemas-agree-with-accepted-input`.

## Evidence

Memory checks using contract, example, decision-table (per-change).
