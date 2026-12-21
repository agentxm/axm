---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/agents/remove/removes-membership-and-owned-outputs.requirement.spec.md#removing-a-coding-agent-retires-it-together-with-the-outputs-only-it-reached"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Removing a coding agent retires it together with the outputs only it reached

## Statement

When a coding agent is removed from the workspace, AXM shall remove it from the durable agent set and remove the owned file outputs no remaining configured agent reaches — a whole file only while its bytes are AXM's last write, or with --discard-modified when AXM recorded writing it, otherwise retaining and reporting it and withdrawing its projection row — retain native MCP and Hook registrations because membership removal grants no native cleanup authority in one operation, shall leave every remaining agent's realization untouched, and shall report retained physical units with the remaining readers or shared policy that requires them. AXM shall refuse and restore the membership change when readback finds an owned output that should have been retired still present or a retained required unit that no longer matches desired content.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

Claude Code declares its own project skills directory while Amp declares the shared `.agents/skills` directory, so one workspace can hold both a single-claimant and a shared agent surface.

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

An agent present on the machine may have no role in a particular workspace. Its presence alone cannot decide the scope of a change.

### Origin

Established as `cli/agents/remove/removes-membership-and-owned-outputs`.

- Supersedes `cli/agents/membership-changes-realize-affected-outputs`.

## Evidence

Runs the built CLI end to end so agent membership preview, apply, and removal prove exit codes, JSON envelopes on stdout, per-agent artifacts on disk, and preserved user-authored native files that in-memory execution cannot observe.

Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.

Platform checks using example (per-change).

Retiring membership belongs to the configuration feature and cleaning up the departing agent's outputs to the reconciliation feature, so the application layer that composes both is the lowest layer at which one operation does both; the outputs it removes are entries in a real directory.

Native agent detection, filtered answers and membership configuration are observed in the disposable selected workspace.

## Verification

- [Acceptance platform checks in removes-membership-and-owned-outputs.test.ts](<../../apps/cli/src/root/agents/removes-membership-and-owned-outputs.test.ts>)
- [Additional process checks in workspace-agent-selection.e2e.test.ts](<../../apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts>)
- [Additional binary checks in binary-smoke.e2e.test.ts](<../../apps/cli-e2e/src/binary-smoke.e2e.test.ts>)
- [Additional process checks in agent-membership.e2e.test.ts](<../../apps/cli-e2e/src/agent-membership.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/agents/remove/removes-membership-and-owned-outputs.requirement.spec.md#removing-a-coding-agent-retires-it-together-with-the-outputs-only-it-reached>)
