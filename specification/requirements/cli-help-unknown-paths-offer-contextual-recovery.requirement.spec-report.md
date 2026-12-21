---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/unknown-paths-offer-contextual-recovery.requirement.spec.md#unknown-help-paths-offer-the-nearest-command-help-and-topic-discovery"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unknown help paths offer the nearest command help and topic discovery

## Statement

When a help path does not resolve, AXM shall report not_found and suggest the longest valid canonical command prefix's help, or root help when no prefix resolves, followed by topic discovery.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/unknown-paths-offer-contextual-recovery`.

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in unknown-paths-offer-contextual-recovery.test.ts](<../../apps/cli/src/root/help/unknown-paths-offer-contextual-recovery.test.ts>)

---

[View source](<../../specs/requirements/cli/help/unknown-paths-offer-contextual-recovery.requirement.spec.md#unknown-help-paths-offer-the-nearest-command-help-and-topic-discovery>)
