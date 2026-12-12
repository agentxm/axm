---
type: Checklist
title: CLI
description: Evaluate whether commands parse input consistently, work unattended, and expose predictable output and exit behavior.
tags: [effect, effect-v4, cli, commands, flags, prompts, terminal]
status: stable
sources:
  - id: effect-command
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cli/Command.ts
    title: Effect 4.2.1 command composition
  - id: effect-parse
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Param.test.ts
    title: Effect 4.2.1 parameter validation tests
  - id: effect-prompt
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Prompt.test.ts
    title: Effect 4.2.1 prompt tests
  - id: effect-terminal
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestTerminal.test.ts
    title: Effect 4.2.1 TestTerminal tests
  - id: applied-cli
    resource: https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/apps/cli/src/validate-command-path.test.ts
    title: AXM command path tests at b634b79 (Effect 4.2.1)
generated: { by: codex/gpt-6, at: 2026-12-12T03:21:33Z }
---

# CLI

- [ ] Build subcommands and shared flags in one `Command` tree. Verify that
  parsing, help, and shell completions agree on the available commands and
  global flags.[^effect-command][^applied-cli]
- [ ] Distinguish missing input from invalid input. Test `orElse` and
  `orElseResult` with a malformed primary value and an absent alternative so a
  default cannot hide the error.[^effect-parse]
- [ ] Report rejected argument and flag values as `CliError.ValidationError`
  when custom validation fails. Check that the diagnostic identifies the input
  and explains how to correct it.
- [ ] Choose when to prompt. With no interactive terminal, require explicit
  input or a documented default and verify the command cannot hang waiting for a
  reply.
- [ ] Keep machine-readable stdout parseable when help, progress, or diagnostics
  are enabled. Check stderr separately.
- [ ] Map cancellation, help, validation failure, and command failure to
  intentional exit behavior at the runtime boundary.
- [ ] Script keys and text with `TestTerminal`. Check displayed prompts,
  correction after invalid input, and cancellation. With `open: true`, call
  `endInput` to exercise EOF.[^effect-terminal][^effect-prompt]

## Resources

- [Effect 4.2.1 command composition](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/cli/Command.ts)
- [Effect 4.2.1 parameter validation tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Param.test.ts)
- [Effect 4.2.1 prompt tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/cli/Prompt.test.ts)
- [Effect 4.2.1 TestTerminal tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/TestTerminal.test.ts)
- [AXM command path tests at b634b79 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/apps/cli/src/validate-command-path.test.ts)

See [Testing](testing.md) for console assertions and [Child processes](child-processes.md)
for programs launched by the command.

[^effect-command]: Effect 4.2.1 command composition.

[^effect-parse]: Effect 4.2.1 parameter validation tests.

[^effect-prompt]: Effect 4.2.1 prompt tests.

[^effect-terminal]: Effect 4.2.1 TestTerminal tests.

[^applied-cli]: AXM command path tests at b634b79 (Effect 4.2.1).
