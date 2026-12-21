---
type: requirement-spec
id: cli_agents_add_records-membership-and-realizes-outputs
verification:
  - name: "Acceptance platform checks in records-membership-and-realizes-outputs.test.ts"
    source: ../../../../../apps/cli/src/root/agents/records-membership-and-realizes-outputs.test.ts
  - name: "Additional process checks in workspace-agent-selection.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts
  - name: "Additional process checks in agent-membership.e2e.test.ts"
    source: ../../../../../apps/cli-e2e/src/agent-membership.e2e.test.ts
---

# Adding a coding agent records it durably and realizes installed extensions for it

## Statement

When a coding agent is added to the workspace, AXM shall record it in the configured agent set and realize installed extensions on its supported native and shared surfaces as permitted by workspace activation and instruction settings in one operation. If an enabled Hook has no supported native implementation for a proposed target, AXM shall refuse the membership change without modifying configured membership or installed outputs.

## Applies to

**Targets:** [AXM CLI](../../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Agent interoperability](../../../../axm.system.spec.md#agent-interoperability)
- [Workspace intent fidelity](../../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/add/records-membership-and-realizes-outputs`.

- Supersedes `cli/agents/membership-changes-realize-affected-outputs`.

## Evidence

Runs the built CLI end to end so agent membership preview, apply, and removal prove exit codes, JSON envelopes on stdout, per-agent artifacts on disk, and preserved user-authored native files that in-memory execution cannot observe.

Platform checks using example (per-change).

Recording membership belongs to the configuration feature and realizing installed extensions to the reconciliation feature, so the application layer that composes both is the lowest layer at which one operation does both; the workspace it writes is a real directory.

Native agent detection, filtered answers and membership configuration are observed in the disposable selected workspace.
