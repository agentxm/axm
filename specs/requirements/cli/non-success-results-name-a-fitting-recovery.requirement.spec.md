---
type: requirement-spec
id: cli_non-success-results-name-a-fitting-recovery
verification:
  - name: "Memory checks in non-success-results-name-a-fitting-recovery.test.ts"
    source: ../../../apps/cli/src/non-success-results-name-a-fitting-recovery.test.ts
---

# A result that did not succeed names a recovery that fits it

## Statement

When an operation settles partial, failed, blocked, or interrupted, its `Next` shall name at least one recovery that fits the outcome — the emitting command narrowed to the units that did not settle where an unchanged retry can help, or a recovery the producer of a failure stated, for every unit that failed — and shall not consist solely of a generic inventory suggestion; where no command can change the outcome, it shall offer no retry; and in a user-scope workspace each classified recovery invocation shall appear once, addressed with `--scope user` exactly when its route accepts that flag. Whether a retry can help is the kernel's one decision per failure: the producer's stated retryability, or else its category.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Extension adoption](../../axm.system.spec.md#extension-adoption)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/non-success-results-name-a-fitting-recovery`.

- [`cli/unsettled-units-state-their-reason`](unsettled-units-state-their-reason.requirement.spec.md)

- [`cli/recovery-commands-preserve-classified-arguments`](recovery-commands-preserve-classified-arguments.requirement.spec.md)

## Evidence

Memory checks using example, decision-table (per-change).

The recovery is derived from the settled resolution and the adapter's own route spelling, both in memory. Which blocker a command's own refusal admits is the emitting feature's and is not decided here.

Examples drive the shared operation document and the retry policy. That each adapter spells its own route correctly is witnessed by that adapter's tests. To close this gap, bind adapter evidence here when a route's spelling becomes an accepted obligation of its own.
