---
type: requirement-spec
id: cli_terminal-decoration-follows-the-destination
verification:
  - name: "Memory checks in terminal-decoration-follows-the-destination.test.ts"
    source: ../../../apps/cli/src/screen/terminal-decoration-follows-the-destination.test.ts
---

# Decoration respects each destination and the user's terminal preferences

## Statement

AXM shall decorate human headings on color terminals with the terminal palette or a selected light or dark truecolor palette, adding emoji only in Unicode output outside CI and quiet mode unless disabled independently with AXM_EMOJI. AXM_NO_ANIMATION shall disable transient drawing independently of prompts, color and static observations.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Extension adoption](../../axm.system.spec.md#extension-adoption)
- [Actionable diagnostics](../../axm.system.spec.md#actionable-diagnostics)

## Rationale

People need to reach the chosen capability from the tools and workspaces they already use.

### Origin

Established as `cli/terminal-decoration-follows-the-destination`.

- [`cli/ascii-human-output-preserves-content`](ascii-human-output-preserves-content.requirement.spec.md)

- [`cli/non-tty-output-is-plain-and-unpadded`](non-tty-output-is-plain-and-unpadded.requirement.spec.md)

## Evidence

Memory checks using decision-table (per-change).

Recording streams supply terminal facts to the production policy and renderer.
