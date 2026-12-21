---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/help/topic-links-preserve-context.requirement.spec.md#topic-links-keep-canonical-destinations-and-contextual-explanations"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Topic links keep canonical destinations and contextual explanations

## Statement

The help index shall use the canonical topic registry descriptions without terminal periods. Commands shall own contextual Learn More explanations rather than copy index descriptions. Every topic destination shall exist, and a command with a matching topic shall link to it. Human result suggestions shall retain the Next label.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A reader working at a terminal needs advice that applies to the command and version they can actually run.

### Origin

Established as `cli/help/topic-links-preserve-context`.

- [`cli/command-help-is-complete`](<cli-command-help-is-complete.requirement.spec-report.md>)

## Evidence

Memory checks using contract, example (per-change).

## Verification

- [Memory checks in learn-more.test.ts](<../../apps/cli/src/learn-more.test.ts>)

---

[View source](<../../specs/requirements/cli/help/topic-links-preserve-context.requirement.spec.md#topic-links-keep-canonical-destinations-and-contextual-explanations>)
