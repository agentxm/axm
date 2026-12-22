import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Schema from "effect/Schema";
import {
  AGENTS_BY_ID,
  AgentSchema,
  evaluateHookInstallability,
  makeAgentCatalogEntry,
  type HookEventMapping,
} from "./index.js";

export const specification = defineSpecification({
  requirement: "agents/catalog/qualifies-native-hook-events",
  title: "Native Hook capability claims belong to a single event and invocation mechanism",
  statement:
    "AXM shall preserve the native protocol, event, delivery boundary, payload, effects, failure behavior and evidence for each invocation mechanism without inferring shared behavior from spelling, another registration or an unrelated capability.",
  class: "functional",
  role: "interface",
  goals: ["agent-interoperability", "actionable-diagnostics"],
  boundary: "memory",
  methods: ["contract", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "Catalog examples establish how reviewed claims are reported and selected. They do not run a vendor host.",
      retirementCondition:
        "Supply separate attributable exercises of the host version and profile for any runtime guarantee.",
    },
  ],
});

const command = { type: "command" };
const denial = {
  event: "PreToolUse",
  effects: ["deny-call"],
  coverage: "matched",
  onFailure: "host",
} as const;
const qoder = AGENTS_BY_ID.qoder;
const withEvents = (events: readonly HookEventMapping[]) =>
  Schema.decodeUnknownSync(AgentSchema)({
    ...qoder,
    capabilities: {
      ...qoder.capabilities,
      hook: {
        ...qoder.capabilities.hook,
        native: { ...qoder.capabilities.hook.native, events },
      },
    },
  });

describe("Native Hook evidence", () => {
  it("prevents command denial from borrowing an HTTP decision or a different event's decision", () => {
    const base = qoder.capabilities.hook.native.events[0];
    const observer = { ...base, nativeName: "Inspect", effects: [], output: "Observer only" };
    const agent = withEvents([
      observer,
      { ...base, nativeName: "Inspect", mechanism: "http" },
      base,
    ]);
    expect(
      evaluateHookInstallability(agent, { event: "Inspect", handler: command }, denial),
    ).toMatchObject({ installable: false, reason: expect.stringContaining("deny-call") });
    expect(
      evaluateHookInstallability(
        agent,
        { event: "Inspect", handler: command },
        { ...denial, effects: [] },
      ),
    ).toMatchObject({ installable: true, event: { mechanism: "command-stdin", effects: [] } });
    expect(() => withEvents([base, base])).toThrow();
  });

  it("requires the protocol identifier even for a surface with a different name", () => {
    expect(
      evaluateHookInstallability(
        AGENTS_BY_ID.windsurf,
        { event: "PreToolUse", handler: command },
        denial,
        "publication",
      ),
    ).toMatchObject({ installable: false, reason: expect.stringContaining("devin") });
  });

  it("keeps approval and per-model observers native without broadening their delivery boundaries", () => {
    const codex = AGENTS_BY_ID.codex;
    const approval = { event: "PermissionRequest", handler: command };
    expect(evaluateHookInstallability(codex, approval, denial)).toMatchObject({
      installable: false,
    });
    expect(
      evaluateHookInstallability(codex, approval, {
        ...denial,
        event: "native",
        effects: ["deny-approval"],
      }),
    ).toMatchObject({ installable: true });
    const request = { event: "PreModelRequest", handler: command };
    expect(
      evaluateHookInstallability(codex, request, {
        ...denial,
        event: "UserPromptSubmit",
        effects: [],
      }),
    ).toMatchObject({ installable: false });
    expect(
      evaluateHookInstallability(codex, request, { ...denial, event: "native", effects: [] }),
    ).toMatchObject({ installable: true });
  });

  it("distinguishes failed result coverage and native follow-up prompts from shared control effects", () => {
    expect(
      evaluateHookInstallability(
        AGENTS_BY_ID["claude-code"],
        { event: "PostToolUse", handler: command },
        { ...denial, event: "PostToolUse", effects: ["add-context"], coverage: "all" },
      ),
    ).toMatchObject({ installable: false });
    expect(
      evaluateHookInstallability(
        AGENTS_BY_ID.codex,
        { event: "Stop", handler: command },
        { ...denial, event: "Stop", effects: ["request-continuation"] },
      ),
    ).toMatchObject({ installable: false });
    expect(
      evaluateHookInstallability(
        AGENTS_BY_ID["gemini-cli"],
        { event: "AfterTool", handler: command },
        { ...denial, event: "native", effects: ["replace-result"] },
      ),
    ).toMatchObject({ installable: true });
  });

  it("does not promote MCP-only output replacement to a general capability", () => {
    for (const [agent, event] of [
      ["claude-code", "PostToolUse"],
      ["cursor", "postToolUse"],
    ] as const) {
      expect(
        evaluateHookInstallability(
          AGENTS_BY_ID[agent],
          { event, matcher: "Write", handler: command },
          { ...denial, event: "native", effects: ["replace-result"] },
        ),
      ).toMatchObject({ installable: false });
    }
  });
  it("publishes a native payload and distinguishes malformed output from timeouts without certifying execution", () => {
    const { native } = makeAgentCatalogEntry(AGENTS_BY_ID.cursor).capabilities.hook;
    const commandEvent = native.hooks?.events.find(
      (event) => event.nativeName === "preToolUse" && event.mechanism === "command-stdin",
    );
    expect(native.hooks?.protocol).toBe("cursor");
    expect(commandEvent).toMatchObject({
      canonical: "PreToolUse",
      input: expect.arrayContaining(["tool_name", "tool_input"]),
      toolProfile: "absent",
      failure: { invalidOutput: "prevent", timeout: "proceed" },
      sources: expect.arrayContaining(["https://cursor.com/docs/hooks"]),
    });
    expect(commandEvent?.verification).toBeUndefined();
  });

  it("rejects timeouts Codex clamps only on its short-lived events", () => {
    const check = (event: string, timeoutMs: number) =>
      evaluateHookInstallability(AGENTS_BY_ID.codex, {
        event,
        handler: { ...command, timeoutMs },
      });
    for (const event of ["SessionEnd", "Interrupt"]) {
      expect(check(event, 3000).installable).toBe(true);
      expect(check(event, 5000)).toMatchObject({
        installable: false,
        reason: expect.stringContaining("3000 ms"),
      });
    }
    expect(check("PreToolUse", 5000).installable).toBe(true);
  });

  it("refuses timeouts whose serialization changes meaning on Qwen", () => {
    const check = (timeoutMs: number) =>
      evaluateHookInstallability(
        AGENTS_BY_ID["qwen-code"],
        { event: "PreToolUse", handler: { ...command, timeoutMs } },
        denial,
      );
    expect(check(999000).installable).toBe(true);
    expect(check(1000000).installable).toBe(false);
    expect(check(450).installable).toBe(false);
  });
});
