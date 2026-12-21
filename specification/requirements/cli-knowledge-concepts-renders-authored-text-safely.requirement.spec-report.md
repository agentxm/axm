---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/knowledge/concepts/renders-authored-text-safely.requirement.spec.md#human-discovery-output-preserves-text-without-terminal-control"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Human discovery output preserves text without terminal control

## Statement

When rendering bundle-authored Knowledge text for a person, AXM shall preserve ordinary text and line structure while displaying terminal-control and bidirectional-control characters as inert escapes. Related results shall retain their concept references at narrow widths. Paged queries shall report the visible and total counts and offer the next page with the same criteria in verbose output.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

An agent may consult just one concept. Addressing and reading that concept needs to remain reliable across sources and presentations.

### Origin

Established as `cli/knowledge/concepts/renders-authored-text-safely`.

- [`apps/cli/src/root/knowledge/concepts/terminal-text.ts`](<../../apps/cli/src/root/knowledge/concepts/terminal-text.ts>)

- `apps/cli/src/root/knowledge/concepts/terminal-text.test.ts`

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.

## Verification

- [Platform checks in renders-authored-text-safely.test.ts](<../../apps/cli/src/root/knowledge/concepts/renders-authored-text-safely.test.ts>)

---

[View source](<../../specs/requirements/cli/knowledge/concepts/renders-authored-text-safely.requirement.spec.md#human-discovery-output-preserves-text-without-terminal-control>)
