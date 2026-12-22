import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { HookBehaviorSchema } from "@agentxm/extension-model/unstable/hooks/manifest-schema";

// Extracted from https://agent-plugins.org/schemas/1.1.0/hooks.schema.json
// Only required input fields and the closed decision objects. No optional tool profiles.
// Keep this comparison independent of native command handlers and installation.
const wire = {
  sessionStartInput: {
    type: "object",
    properties: {
      hook_event_name: { const: "SessionStart" },
      session_id: { type: "string", minLength: 1 },
      cwd: { type: "string", minLength: 1 },
    },
    required: ["hook_event_name", "session_id", "cwd"],
    additionalProperties: false,
  },
  sessionStartOutput: {
    type: "object",
    properties: { additional_context: { type: "string", minLength: 1 } },
    required: ["additional_context"],
    additionalProperties: false,
  },
  userPromptSubmitInput: {
    type: "object",
    properties: {
      hook_event_name: { const: "UserPromptSubmit" },
      session_id: { type: "string", minLength: 1 },
      cwd: { type: "string", minLength: 1 },
      prompt: { type: "string" },
    },
    required: ["hook_event_name", "session_id", "cwd", "prompt"],
    additionalProperties: false,
  },
  userPromptSubmitOutput: {
    oneOf: [
      {
        type: "object",
        properties: { additional_context: { type: "string", minLength: 1 } },
        required: ["additional_context"],
        additionalProperties: false,
      },
      {
        type: "object",
        properties: { decision: { const: "deny" }, reason: { type: "string", minLength: 1 } },
        required: ["decision", "reason"],
        additionalProperties: false,
      },
    ],
  },
  preToolUseInput: {
    type: "object",
    properties: {
      hook_event_name: { const: "PreToolUse" },
      session_id: { type: "string", minLength: 1 },
      cwd: { type: "string", minLength: 1 },
      tool_use_id: { type: "string", minLength: 1 },
      tool_name: { type: "string", minLength: 1 },
      tool_input: true,
    },
    required: ["hook_event_name", "session_id", "cwd", "tool_use_id", "tool_name", "tool_input"],
    additionalProperties: false,
  },
  preToolUseOutput: {
    oneOf: [
      {
        type: "object",
        properties: { decision: { const: "allow" } },
        required: ["decision"],
        additionalProperties: false,
      },
      {
        type: "object",
        properties: { decision: { const: "deny" }, reason: { type: "string", minLength: 1 } },
        required: ["decision", "reason"],
        additionalProperties: false,
      },
    ],
  },
  postToolUseInput: {
    type: "object",
    properties: {
      hook_event_name: { const: "PostToolUse" },
      session_id: { type: "string", minLength: 1 },
      cwd: { type: "string", minLength: 1 },
      tool_use_id: { type: "string", minLength: 1 },
      tool_name: { type: "string", minLength: 1 },
      tool_input: true,
      tool_result: true,
    },
    required: [
      "hook_event_name",
      "session_id",
      "cwd",
      "tool_use_id",
      "tool_name",
      "tool_input",
      "tool_result",
    ],
    additionalProperties: false,
  },
  postToolUseOutput: {
    type: "object",
    properties: { additional_context: { type: "string", minLength: 1 } },
    required: ["additional_context"],
    additionalProperties: false,
  },
  stopInput: {
    type: "object",
    properties: {
      hook_event_name: { const: "Stop" },
      session_id: { type: "string", minLength: 1 },
      cwd: { type: "string", minLength: 1 },
      continuation_active: { type: "boolean" },
    },
    required: ["hook_event_name", "session_id", "cwd", "continuation_active"],
    additionalProperties: false,
  },
  stopOutput: {
    type: "object",
    properties: { decision: { const: "continue" }, reason: { type: "string", minLength: 1 } },
    required: ["decision", "reason"],
    additionalProperties: false,
  },
} as const;

const session = { session_id: "test", cwd: "/work" };
const tool = { ...session, tool_use_id: "1", tool_name: "write", tool_input: { file: "a" } };
const denial = { decision: "deny", reason: "read only" };
const context = { additional_context: "one result" };

describe("Agent Plugins 1.1 handler boundary comparison", () => {
  const json = new Ajv2020({ strict: true });
  for (const [event, request, response, effect, inputSchema, outputSchema] of [
    [
      "SessionStart",
      session,
      context,
      "add-context",
      wire.sessionStartInput,
      wire.sessionStartOutput,
    ],
    [
      "UserPromptSubmit",
      { ...session, prompt: "submitted" },
      denial,
      "deny-request",
      wire.userPromptSubmitInput,
      wire.userPromptSubmitOutput,
    ],
    [
      "UserPromptSubmit",
      { ...session, prompt: "submitted" },
      context,
      "add-context",
      wire.userPromptSubmitInput,
      wire.userPromptSubmitOutput,
    ],
    ["PreToolUse", tool, denial, "deny-call", wire.preToolUseInput, wire.preToolUseOutput],
    [
      "PreToolUse",
      tool,
      { decision: "allow" },
      "satisfy-permission",
      wire.preToolUseInput,
      wire.preToolUseOutput,
    ],
    [
      "PostToolUse",
      { ...tool, tool_result: { error: "read only" } },
      context,
      "add-context",
      wire.postToolUseInput,
      wire.postToolUseOutput,
    ],
    [
      "Stop",
      { ...session, continuation_active: true },
      { decision: "continue", reason: "check result" },
      "request-continuation",
      wire.stopInput,
      wire.stopOutput,
    ],
  ] as const) {
    it(`maps ${event} to ${effect} without assuming native support`, () => {
      const input = json.compile(inputSchema);
      const output = json.compile(outputSchema);
      expect(input({ ...request, hook_event_name: event })).toBe(true);
      expect(input({ ...request, hook_event_name: "other" })).toBe(false);
      expect(output(response)).toBe(true);
      expect(output({})).toBe(false);
      expect(output({ ...denial, ...context })).toBe(false);
      expect(output({ decision: "allow", updatedInput: {} })).toBe(false);
      expect(
        Schema.is(HookBehaviorSchema)({
          event,
          effects: [effect],
          coverage: "matched",
          onFailure: "host",
        }),
      ).toBe(true);
    });
  }
});
