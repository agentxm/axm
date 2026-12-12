---
type: Checklist
title: Language models and tools
description: Review structured output, tool execution and approval, and interrupted streams in an Effect AI conversation.
tags: [effect, effect-v4, ai, languagemodel, chat, toolkit, approval, structured-output, streaming]
status: stable
sources:
  - id: model
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/LanguageModel.ts
    title: Effect 4.2.1 model service and codec transformers
  - id: tools
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/71_ai/20_tools.ts
    title: Effect 4.2.1 tools and handler layers
  - id: tool
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Tool.ts
    title: Effect 4.2.1 approval and tool failure modes
  - id: adapter
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/pi/src/internal/provider.ts
    title: Alchemy adapter with external tool execution
  - id: chat
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Chat.ts
    title: Effect 4.2.1 session history
  - id: tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/LanguageModel.test.ts
    title: Effect 4.2.1 incomplete responses, tool failures and stream retries
generated: { by: codex/gpt-6, at: 2026-12-12T14:03:03Z }
---

# Language models and tools

`effect/ai` is marked unstable in Effect 4.2.1. Check the installed minor version.

- [ ] Scope `Chat` history to the conversation that owns it. Check which model, prior
  messages and provider state a new turn will inherit, especially after restoring a
  session.[^model][^chat]
- [ ] Check that structured output passes the codec returned by the provider’s
  transformer. The provider’s JSON Schema can admit values that fail those local
  checks.[^model]
- [ ] Assign each tool call one executor. When a host runs the tools, disable local
  resolution and preserve the call ID through the response.[^tools][^adapter]
- [ ] With `disableToolCallResolution`, strict validation checks names and encoded
  parameters. If `toolCallValidation` is `"deferred"`, validate names and unknown
  arguments before dispatch.[^model][^adapter]
- [ ] For tools requiring approval, preserve the pending call and its identity until
  a decision arrives. Exercise denial and an incomplete response without inventing a
  tool result.[^tool][^tests]
- [ ] Choose whether a tool failure should fail generation (`failureMode: "error"`)
  or return to the model as a result (`"return"`). Check what information that result
  exposes.[^tool][^tools]
- [ ] Track committed tool effects separately from the stream’s finish reason. An
  incomplete finish can interrupt active handlers while leaving earlier results
  intact.[^tests]
- [ ] Bound further turns and retries. Simulate cancellation, a provider failure
  after a tool call, and a partial stream. Verify that fallback cannot replay a
  completed write.[^tests][^adapter]

For tools exposed over a protocol, check the [MCP server contract](mcp-servers.md).

[^model]: [Effect 4.2.1 model service and codec transformers](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/LanguageModel.ts).

[^tools]: [Effect 4.2.1 tools and handler layers](https://github.com/Effect-TS/effect/blob/effect%404.2.1/ai-docs/src/71_ai/20_tools.ts).

[^tool]: [Effect 4.2.1 approval and tool failure modes](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Tool.ts).

[^adapter]: [Alchemy adapter with external tool execution](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/pi/src/internal/provider.ts).

[^chat]: [Effect 4.2.1 session history](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Chat.ts).

[^tests]: [Effect 4.2.1 incomplete responses, tool failures and stream retries](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/LanguageModel.test.ts).
