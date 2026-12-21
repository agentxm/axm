---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/registry-input-selects-services.requirement.spec.md#an-explicit-registry-selects-transport-and-credential-binding-together"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# An explicit Registry selects transport and credential binding together

## Statement

Published lifecycle, visibility, and view commands shall resolve --registry as a configured source name or absolute http(s) origin before composing Registry transport and credentials. An explicit selection shall override the settings default without sending requests to the unselected Registry, and shall present an ambient credential only when it names the settings-selected default Registry.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/registry-input-selects-services`.

- [`cli/settings-select-default-registry`](<cli-settings-select-default-registry.requirement.spec-report.md>)

- [`cli/publication-uses-explicit-registry-target`](<cli-publication-uses-explicit-registry-target.requirement.spec-report.md>)

- [`cli/credentials-stay-with-their-registry`](<cli-credentials-stay-with-their-registry.requirement.spec-report.md>)

## Evidence

Process checks using decision-table (per-change).

Two real loopback servers distinguish selected and default origins under the built CLI; each server records the bearer header it receives.

The selected server refuses lookup with not_found. These examples establish target and credential composition before a possible write; transition effects are exercised by their owning specifications. To close this gap, retain composition checks alongside the owning acknowledged-transition evidence.

## Verification

- [Process checks in explicit-registry-selects-services.e2e.test.ts](<../../apps/cli-e2e/src/explicit-registry-selects-services.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/registry-input-selects-services.requirement.spec.md#an-explicit-registry-selects-transport-and-credential-binding-together>)
