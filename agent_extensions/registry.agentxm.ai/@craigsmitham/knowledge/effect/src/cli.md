---
type: Checklist
title: CLI
description: Evaluate whether commands parse input consistently, work unattended, and expose predictable output and exit behavior.
tags: [effect, effect-v4, cli, commands, flags, prompts, terminal, validation, help, stdout, exit-code]
status: stable
sources:
  - id: effect-command
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cli/Command.ts
    title: Effect 4.2.1 command composition
  - id: applied-cli
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/apps/cli/src/validate-command-path.test.ts
    title: AXM command path tests at 3ba5726 (Effect 4.2.1)
  - id: effect-parse
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Param.test.ts
    title: Effect 4.2.1 parameter validation tests
  - id: effect-validation
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Command.test.ts
    title: Effect 4.2.1 command validation and help tests
  - id: applied-prompt
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/apps/cli/src/cli-runtime/machine-mode-never-prompts.spec.ts
    title: AXM unattended command tests at 3ba5726 (Effect 4.2.1)
  - id: effect-terminal
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestTerminal.test.ts
    title: Effect 4.2.1 TestTerminal tests
  - id: effect-prompt
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Prompt.test.ts
    title: Effect 4.2.1 prompt tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# CLI

- [ ] Keep parsing, help and completions consistent with the `Command` tree.
  Test shared flags on either side of a subcommand and reject global flags
  outside their declared scope.[^effect-command][^applied-cli]
- [ ] Distinguish missing input from invalid input. Test `orElse` and
  `orElseResult` with a malformed primary value and an absent alternative so a
  default cannot hide the error.[^effect-parse]
- [ ] Check what reaches `Command.validate` after defaults and prompts. Use
  `Flag.optional` when omission differs from an explicit default. Verify a
  rejected combination never reaches the handler.[^effect-command]
- [ ] Match diagnostics to the rejected input. A single invalid parameter can
  yield `CliError.InvalidValue`. Validation after `orElse` can yield
  `CliError.ValidationError`. Use the latter for cross-field help or a domain
  error when callers must distinguish the failure.[^effect-parse][^effect-validation]
- [ ] With no interactive terminal, require explicit input or a documented
  default. Verify unattended calls cannot hang waiting for a prompt.[^applied-prompt]
- [ ] Keep machine-readable stdout parseable and check stderr separately.
  `renderErrors: false` still presents help. Use `CliOutput.Presenter` when
  the host owns that output.[^effect-command][^effect-validation]
- [ ] Test exit behavior for cancellation, explicit help, missing subcommands,
  invalid input and handler failure. Inspect `ShowHelp.errors` to distinguish
  implicit help from a rejected invocation.[^effect-validation]
- [ ] Script keys and text with `TestTerminal`. Check displayed prompts,
  correction after invalid input and cancellation. With `open: true`, call
  `endInput` to exercise EOF.[^effect-terminal][^effect-prompt]

See [Testing](testing.md) for console assertions and [Child processes](child-processes.md)
for programs launched by the command.

[^effect-command]: [Effect 4.2.1 command composition](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cli/Command.ts).

[^applied-cli]: [AXM command path tests at 3ba5726 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/apps/cli/src/validate-command-path.test.ts).

[^effect-parse]: [Effect 4.2.1 parameter validation tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Param.test.ts).

[^effect-validation]: [Effect 4.2.1 command validation and help tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Command.test.ts).

[^applied-prompt]: [AXM unattended command tests at 3ba5726 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/apps/cli/src/cli-runtime/machine-mode-never-prompts.spec.ts).

[^effect-terminal]: [Effect 4.2.1 TestTerminal tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestTerminal.test.ts).

[^effect-prompt]: [Effect 4.2.1 prompt tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Prompt.test.ts).
