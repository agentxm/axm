---
type: requirement-spec
id: cli_delegated-operations-narrate-external-work
verification:
  - name: "Memory checks in delegated-operations-narrate-external-work.test.ts"
    source: ../../../apps/cli/src/root/upgrade/delegated-operations-narrate-external-work.test.ts
---

# A delegating operation narrates the external work it hands off

## Statement

An operation that delegates work to an external tool shall publish one unit for each command it delegates, nested under the unit that delegated it, and shall publish a wait naming its blocking class and subject for each poll that blocks on that tool, so the delegated work is observable while it runs rather than only after it settles.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/delegated-operations-narrate-external-work`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](machine-progress-events-follow-the-lifecycle-schema.requirement.spec.md)

## Evidence

Memory checks using example, contract (per-change).

The conditional wait narration obligation has no product polling witness after upgrade stopped polling publication. To close this gap, a command that polls an external tool supplies an event-log example for waiting and completion.

Upgrade is the only delegating operation this specification exercises; another command that delegates to an external tool is covered by the statement but not yet by an example. To close this gap, a second command delegates to an external tool and its event log is added to this specification.
