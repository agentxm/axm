---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/settings-contract/published-settings-schema-agrees-with-accepted-input.requirement.spec.md#the-published-settings-schema-describes-what-the-product-accepts"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The published settings schema describes what the product accepts

## Statement

The published settings schema shall agree with the product on every example document, lint rule identity, and severity value it admits, shall not admit an unregistered rule, wildcard rule, or misspelled severity, and shall declare agent selection on the workspace settings document alone, admitting no per-entry agent subset.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

The schema documents shipped as package site content are the same documents published at the public schema URLs that editors and automation fetch.

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `settings-contract/published-settings-schema-agrees-with-accepted-input`.

- Supersedes `settings-contract/published-schemas-agree-with-accepted-input`.

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in published-settings-schema-agrees-with-accepted-input.test.ts](<../../apps/cli/src/published-schemas/published-settings-schema-agrees-with-accepted-input.test.ts>)

---

[View source](<../../specs/requirements/settings-contract/published-settings-schema-agrees-with-accepted-input.requirement.spec.md#the-published-settings-schema-describes-what-the-product-accepts>)
