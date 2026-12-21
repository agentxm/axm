---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/terminal-decoration-follows-the-destination.requirement.spec.md#decoration-respects-each-destination-and-the-users-terminal-preferences"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Decoration respects each destination and the user's terminal preferences

## Statement

AXM shall decorate human headings on color terminals with the terminal palette or a selected light or dark truecolor palette, adding emoji only in Unicode output outside CI and quiet mode unless disabled independently with AXM_EMOJI. AXM_NO_ANIMATION shall disable transient drawing independently of prompts, color and static observations.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/terminal-decoration-follows-the-destination`.

- [`cli/ascii-human-output-preserves-content`](<cli-ascii-human-output-preserves-content.requirement.spec-report.md>)

- [`cli/non-tty-output-is-plain-and-unpadded`](<cli-non-tty-output-is-plain-and-unpadded.requirement.spec-report.md>)

## Evidence

Memory checks using decision-table (per-change).

Recording streams supply terminal facts to the production policy and renderer.

## Verification

- [Memory checks in terminal-decoration-follows-the-destination.test.ts](<../../apps/cli/src/screen/terminal-decoration-follows-the-destination.test.ts>)

---

[View source](<../../specs/requirements/cli/terminal-decoration-follows-the-destination.requirement.spec.md#decoration-respects-each-destination-and-the-users-terminal-preferences>)
