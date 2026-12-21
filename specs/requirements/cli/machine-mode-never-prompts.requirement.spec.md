---
type: requirement-spec
id: cli_machine-mode-never-prompts
verification:
  - name: "Platform checks in machine-mode-never-prompts.test.ts"
    source: ../../../apps/cli/src/cli-runtime/machine-mode-never-prompts.test.ts
---

# Machine output reports missing input or approval without prompting

## Statement

When machine output mode is on, a command that cannot proceed without interactive input or approval shall stop without prompting, identify what it needs, and change no workspace state even from an interactive terminal, while with machine output off and an interactive prompt available the same request shall prompt and honor the answer.

## Applies to

**Targets:** [AXM CLI](../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Machine automation](../../axm.system.spec.md#machine-automation)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/machine-mode-never-prompts`.

## Evidence

Platform checks using example (per-change).

The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.

The skill-selection prompt has no in-memory interaction port, so the evidence that the same request prompts and honors the answer when machine output is off is carried by the setup command only. To close this gap, an in-memory interaction port for the skill-selection prompt lets the harness record that prompt and its answer for install.
