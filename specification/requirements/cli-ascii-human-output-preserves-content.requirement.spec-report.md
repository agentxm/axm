---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/ascii-human-output-preserves-content.requirement.spec.md#ascii-output-changes-display-symbols-while-preserving-content"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# ASCII output changes display symbols while preserving content

## Statement

In human output, AXM shall use seven-bit ASCII display symbols without transliterating content when AXM_ASCII is 1 or true, TERM is dumb, or the declared locale inputs consistently name non-UTF-8 locales, and shall otherwise use Unicode display symbols when locale inputs are absent or consistently name UTF-8 locales.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A person deciding what to try next needs to distinguish their own corrective action from a condition outside their control.

### Origin

Established as `cli/ascii-human-output-preserves-content`.

- [`apps/cli/help/topics/environment.md`](<../../apps/cli/help/topics/environment.md>)

- [`apps/cli/src/screen/output-policy.test.ts`](<../../apps/cli/src/screen/output-policy.test.ts>)

- [`apps/cli/src/screen/paint-text.test.ts`](<../../apps/cli/src/screen/paint-text.test.ts>)

## Evidence

Memory checks using decision-table, example (per-change).

Examples drive production policy, Output, and painter over recording streams with supplied terminal facts. They cover status, change, progress, separator, truncation, content, and absent-value examples, not an actual terminal font, locale installation, or every authored document. To close this gap, add platform, progress, prompt, or new document evidence when its distinct display-symbol obligation is allocated.

## Open questions

Which locale input controls glyph selection when LC_ALL, LC_CTYPE, and LANG disagree? Earlier environment prose described a non-UTF-8 input selecting ASCII, while the resolver and an internal example select Unicode if any input names UTF-8; this requirement does not decide mixed-locale precedence.

## Verification

- [Memory checks in ascii-human-output-preserves-content.test.ts](<../../apps/cli/src/screen/ascii-human-output-preserves-content.test.ts>)

---

[View source](<../../specs/requirements/cli/ascii-human-output-preserves-content.requirement.spec.md#ascii-output-changes-display-symbols-while-preserving-content>)
