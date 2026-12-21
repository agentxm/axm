---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/extension-identities-stay-readable.requirement.spec.md#extension-headings-keep-distinct-identities-and-legible-labels"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Extension headings keep distinct identities and legible labels

## Statement

AXM shall retain explicit text labels for the seven extension types, use distinct heading icons and colors in expressive output, mark the type within mixed operation and publication identifiers without repeating icons per row, keep terminal inks at 4.5:1 contrast or higher on their reference backgrounds and give warnings and errors precedence over decorative styling.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

The dark and light reference backgrounds are #161616 and #ffffff.

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/extension-identities-stay-readable`.

- [`cli/terminal-decoration-follows-the-destination`](<cli-terminal-decoration-follows-the-destination.requirement.spec-report.md>)

## Evidence

Memory checks using example (per-change).

The renderer emits terminal text and color values without a device.

## Verification

- [Memory checks in extension-identities-stay-readable.test.ts](<../../apps/cli/src/screen/extension-identities-stay-readable.test.ts>)

---

[View source](<../../specs/requirements/cli/extension-identities-stay-readable.requirement.spec.md#extension-headings-keep-distinct-identities-and-legible-labels>)
