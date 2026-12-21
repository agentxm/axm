---
type: requirement-spec
id: cli_parameters_roles-match-supported-inputs
verification:
  - name: "Memory checks in parameter-roles-match-supported-inputs.test.ts"
    source: ../../../../apps/cli/src/root/shared/parameter-roles-match-supported-inputs.test.ts
---

# Parameter roles state their supported grammar and effect

## Statement

Agent subjects shall be positional, membership and inspection filters repeatable, and other single-agent roles separately named. Native import shall offer only configurable agents while rendering may offer hosted agents. Type filters for list, publish, and sync shall be repeatable, while view shall accept a single type to disambiguate a bare name. Sync type choices shall exclude packs. Owner flags shall use owner handles and reject all. Selection and advance-approval help shall name their distinct effects. Hook import and creation shall share the supported protocol choices, and hook configuration help shall state its JSON object and secret-reference grammar. Disable routes shall omit --ignore-release-age while enable routes retain it. Cache verification shall declare its application-state writes. Registry selection shall use a single --registry name-or-HTTP(S)-URL input. Native OAuth help shall state its exclusion of an Authorization header.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)
- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/parameters/roles-match-supported-inputs`.

- [`cli/agent-selection-is-membership-or-filter`](../agent-selection-is-membership-or-filter.requirement.spec.md)

- [`cli/confirmation-flags-have-a-supported-purpose`](../confirmation-flags-have-a-supported-purpose.requirement.spec.md)

## Evidence

Memory checks using contract, decision-table (per-change).
