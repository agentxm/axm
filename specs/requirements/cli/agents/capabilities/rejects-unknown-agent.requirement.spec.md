---
type: requirement-spec
id: cli_agents_capabilities_rejects-unknown-agent
verification:
  - name: "Memory checks in rejects-unknown-agent.test.ts"
    source: ../../../../../packages/core/workspace-features/src/configuration/membership/rejects-unknown-agent.test.ts
---

# A request naming an unsupported coding agent is refused with corrective guidance

## Statement

When a membership or capability request names a coding-agent identifier outside the configurable catalog, AXM shall refuse it before any membership change or report is produced and shall name the nearest supported identifier, or how to list the supported identifiers when none is close.

## Applies to

**Targets:** [Workspace Features](../../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Actionable diagnostics](../../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/capabilities/rejects-unknown-agent`.

- [`packages/core/workspace-features/src/configuration/membership/validate-agent-ids.ts`](../../../../../packages/core/workspace-features/src/configuration/membership/validate-agent-ids.ts)

- [`cli/agent-selection-is-membership-or-filter`](../../agent-selection-is-membership-or-filter.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

## Open questions

cli/agent-selection-is-membership-or-filter separately refuses an unsupported id supplied through the --agent option at parse time; whether that rule should cite this one as the authority for corrective guidance, or stay a distinct parse-time rule, is undecided.
