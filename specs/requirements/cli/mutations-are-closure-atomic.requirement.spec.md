---
type: requirement-spec
id: cli_mutations-are-closure-atomic
verification:
  - name: "Platform checks in mutations-are-closure-atomic.test.ts"
    source: ../../../packages/core/workspace-kernel/src/planning/plan/mutations-are-closure-atomic.test.ts
---

# A workspace change that cannot complete leaves each semantic closure either fully committed or fully restored

## Statement

When a workspace change cannot complete, AXM shall write nothing for a request refused before application or whose prepared candidate is found stale under the workspace lock, shall restore the settings, lockfile, canonical content, and owned projections that a failed semantic closure had changed while leaving independently settled closures committed, and shall report every closure's outcome and any retained state as a failed operation outcome that automation can distinguish.

## Applies to

**Targets:** [Workspace Kernel](../../../packages/core/workspace-kernel/specs/workspace-kernel.component.spec.md)

The nonzero exit an operator observes is the CLI's mapping of these outcomes; cli/exit-codes-match-published-reference owns that mapping and carries the partial and interrupted rows.

The three refusal rows carry the refusal facts of the routes that produce them; the route-level admission grammar is owned by cli/install/non-installable-sources-do-not-mutate.

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Workspace intent fidelity](../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/mutations-are-closure-atomic`.

- [`docs/architecture/workspace/execution.md`](../../../docs/architecture/workspace/execution.md)

- [`docs/architecture/decisions/closure-atomicity-and-recovery.md`](../../../docs/architecture/decisions/closure-atomicity-and-recovery.md)

## Evidence

Platform checks using decision-table, example (per-change).

Closure execution, rollback, and settlement are decided by the plan pipeline over a real temporary workspace; the durable-file effects the rule is about are observable there without a process boundary.

Remote Registry effects are not restored; cli/publish/outcomes-distinguish-unresolved-uploads owns their reporting. To close this gap, the Registry gains a transactional publish contract.
