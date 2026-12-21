---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/agents/catalog/qualifies-native-hook-events.requirement.spec.md#native-hook-capability-claims-belong-to-a-single-event-and-invocation-mechanism"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Native Hook capability claims belong to a single event and invocation mechanism

## Statement

AXM shall preserve the native protocol, event, delivery boundary, payload, effects, failure behavior and evidence for each invocation mechanism without inferring shared behavior from spelling, another registration or an unrelated capability.

## Applies to

**Targets:** [Extension Model](<../components/extension-model/extension-model.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A host might permit an action through one command while an observer with the same event name can only report it. A user relying on enforcement needs evidence for the exact mechanism the [implementation resolver](<extensions-hooks-declare-unambiguous-native-implementations.requirement.spec-report.md>) selected.

### Origin

Established as `agents/catalog/qualifies-native-hook-events`.

## Evidence

Memory checks using contract, decision-table (per-change).

Catalog examples establish how reviewed claims are reported and selected. They do not run a vendor host. To close this gap, supply separate attributable exercises of the host version and profile for any runtime guarantee.

The [command exercises on 2026-12-21](<../../docs/architecture/extensions/hooks.md#command-exercises-on-2026-12-21>) describe the specific registrations, host versions and profiles observed. Their results cannot establish complete delivery across versions or trust policies.

## Verification

- [Memory checks in native-hook-events.test.ts](<../../packages/core/extension-model/src/unstable/agent-capabilities/native-hook-events.test.ts>)

---

[View source](<../../specs/requirements/agents/catalog/qualifies-native-hook-events.requirement.spec.md#native-hook-capability-claims-belong-to-a-single-event-and-invocation-mechanism>)
