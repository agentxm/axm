---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/delegated-operations-narrate-external-work.requirement.spec.md#a-delegating-operation-narrates-the-external-work-it-hands-off"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A delegating operation narrates the external work it hands off

## Statement

An operation that delegates work to an external tool shall publish one unit for each command it delegates, nested under the unit that delegated it, and shall publish a wait naming its blocking class and subject for each poll that blocks on that tool, so the delegated work is observable while it runs rather than only after it settles.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/delegated-operations-narrate-external-work`.

- [`cli/machine-progress-events-follow-the-lifecycle-schema`](<cli-machine-progress-events-follow-the-lifecycle-schema.requirement.spec-report.md>)

## Evidence

Memory checks using example, contract (per-change).

The conditional wait narration obligation has no product polling witness after upgrade stopped polling publication. To close this gap, a command that polls an external tool supplies an event-log example for waiting and completion.

Upgrade is the only delegating operation this specification exercises; another command that delegates to an external tool is covered by the statement but not yet by an example. To close this gap, a second command delegates to an external tool and its event log is added to this specification.

## Verification

- [Memory checks in delegated-operations-narrate-external-work.test.ts](<../../apps/cli/src/root/upgrade/delegated-operations-narrate-external-work.test.ts>)

---

[View source](<../../specs/requirements/cli/delegated-operations-narrate-external-work.requirement.spec.md#a-delegating-operation-narrates-the-external-work-it-hands-off>)
