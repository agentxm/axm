import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import type { Prompt } from "effect/cli";
import * as Option from "effect/Option";
import { extensionSelectionPrompt } from "../../../cli-runtime/extension-selection-interaction-live.js";
import { applyChangesPrompt } from "../../../cli-runtime/resolve-plan-interaction-live.js";
import {
  customSourcePrompt,
  selectAgentsPrompt,
  instructionSourcePrompt,
  instructionSyncPrompt,
  setupPlanPrompt,
} from "../../../workspace-initialization-interaction-live.js";

export const sampleAsks: ReadonlyArray<{
  readonly name: string;
  readonly ask: Prompt.Prompt<unknown>;
}> = [
  {
    name: "agents",
    ask: selectAgentsPrompt({
      allAgents: Object.values(AGENT_DESCRIPTORS),
      detectedIds: ["claude-code", "codex", "cursor", "gemini-cli"],
      projectDetectedIds: ["claude-code", "codex"],
      userDetectedIds: ["cursor", "gemini-cli"],
      suggestedIds: ["claude-code", "codex"],
      configuredIds: [],
    }),
  },
  { name: "apply-changes", ask: applyChangesPrompt },
  { name: "apply-setup", ask: setupPlanPrompt("Telemetry is off.") },
  { name: "instruction-file", ask: customSourcePrompt },
  {
    name: "instruction-source",
    ask: instructionSourcePrompt("AGENTS.md", [
      { fileName: "AGENTS.md", exists: true, lines: 128 },
      { fileName: "CLAUDE.md", exists: true, lines: 64 },
    ]),
  },
  { name: "sync-instructions", ask: instructionSyncPrompt(true) },
  {
    name: "toolkit",
    ask: extensionSelectionPrompt([
      {
        type: "pack",
        name: "toolkit",
        description: Option.none(),
        group: Option.none(),
        brings: [{ type: "skill", name: "review" }],
      },
      {
        type: "skill",
        name: "review",
        description: Option.some("Review a diff"),
        group: Option.none(),
        brings: [],
      },
      {
        type: "skill",
        name: "triage",
        description: Option.some("Sort issues by severity"),
        group: Option.none(),
        brings: [],
      },
    ]),
  },
];
