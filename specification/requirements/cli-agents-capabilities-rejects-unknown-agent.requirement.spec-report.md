---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/capabilities/rejects-unknown-agent.requirement.spec.md#a-request-naming-an-unsupported-coding-agent-is-refused-with-corrective-guidance"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A request naming an unsupported coding agent is refused with corrective guidance

## Statement

When a membership or capability request names a coding-agent identifier outside the configurable catalog, AXM shall refuse it before any membership change or report is produced and shall name the nearest supported identifier, or how to list the supported identifiers when none is close.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/capabilities/rejects-unknown-agent`.

- [`packages/core/workspace-features/src/configuration/membership/validate-agent-ids.ts`](<../../packages/core/workspace-features/src/configuration/membership/validate-agent-ids.ts>)

- [`cli/agent-selection-is-membership-or-filter`](<cli-agent-selection-is-membership-or-filter.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

## Open questions

cli/agent-selection-is-membership-or-filter separately refuses an unsupported id supplied through the --agent option at parse time; whether that rule should cite this one as the authority for corrective guidance, or stay a distinct parse-time rule, is undecided.

## Verification

- [Memory checks in rejects-unknown-agent.test.ts](<../../packages/core/workspace-features/src/configuration/membership/rejects-unknown-agent.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/capabilities/rejects-unknown-agent.requirement.spec.md#a-request-naming-an-unsupported-coding-agent-is-refused-with-corrective-guidance>)
