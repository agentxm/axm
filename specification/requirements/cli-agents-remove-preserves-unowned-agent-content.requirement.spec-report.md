---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/remove/preserves-unowned-agent-content.requirement.spec.md#removing-a-coding-agent-never-removes-agent-native-content-without-axm-ownership-proof"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Removing a coding agent never removes agent-native content without AXM ownership proof

## Statement

When a coding agent is removed from the workspace, AXM shall remove only agent-native content it can prove it owns and shall leave hand-authored content in the same agent directory untouched.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)
- [Agent interoperability](<../goals.md#agent-interoperability>)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/remove/preserves-unowned-agent-content`.

- Supersedes `cli/agents/membership-changes-realize-affected-outputs`.

## Evidence

Runs the built CLI end to end so agent membership preview, apply, and removal prove exit codes, JSON envelopes on stdout, per-agent artifacts on disk, and preserved user-authored native files that in-memory execution cannot observe.

Platform checks using example (per-change).

Ownership is proven by what a real agent directory entry is — a link into a canonical root, or a hand-authored file that is neither — so the evidence is the directory itself before and after the removal.

## Verification

- [Acceptance platform checks in preserves-unowned-agent-content.test.ts](<../../apps/cli/src/root/agents/preserves-unowned-agent-content.test.ts>)
- [Additional process checks in agent-membership.e2e.test.ts](<../../apps/cli-e2e/src/agent-membership.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/remove/preserves-unowned-agent-content.requirement.spec.md#removing-a-coding-agent-never-removes-agent-native-content-without-axm-ownership-proof>)
