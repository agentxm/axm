---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/parameters/roles-match-supported-inputs.requirement.spec.md#parameter-roles-state-their-supported-grammar-and-effect"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Parameter roles state their supported grammar and effect

## Statement

Agent subjects shall be positional, membership and inspection filters repeatable, and other single-agent roles separately named. Native import shall offer only configurable agents while rendering may offer hosted agents. Type filters for list, publish, and sync shall be repeatable, while view shall accept a single type to disambiguate a bare name. Sync type choices shall exclude packs. Owner flags shall use owner handles and reject all. Selection and advance-approval help shall name their distinct effects. Hook import and creation shall share the supported protocol choices, and hook configuration help shall state its JSON object and secret-reference grammar. Disable routes shall omit --ignore-release-age while enable routes retain it. Cache verification shall declare its application-state writes. Registry selection shall use a single --registry name-or-HTTP(S)-URL input. Native OAuth help shall state its exclusion of an Authorization header.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/parameters/roles-match-supported-inputs`.

- [`cli/agent-selection-is-membership-or-filter`](<cli-agent-selection-is-membership-or-filter.requirement.spec-report.md>)

- [`cli/confirmation-flags-have-a-supported-purpose`](<cli-confirmation-flags-have-a-supported-purpose.requirement.spec-report.md>)

## Evidence

Memory checks using contract, decision-table (per-change).

## Verification

- [Memory checks in parameter-roles-match-supported-inputs.test.ts](<../../apps/cli/src/root/shared/parameter-roles-match-supported-inputs.test.ts>)

---

[View source](<../../specs/requirements/cli/parameters/roles-match-supported-inputs.requirement.spec.md#parameter-roles-state-their-supported-grammar-and-effect>)
