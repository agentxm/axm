import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import type { Prompt } from "effect/cli";
import * as Option from "effect/Option";
import { extensionSelection } from "../../../cli-runtime/extension-selection-interaction-live.js";
import type { TerminalSize } from "../../../screen/index.js";
import { applyChangesPrompt } from "../../../cli-runtime/resolve-plan-interaction-live.js";
import {
  customSourcePrompt,
  selectAgentsPrompt,
  instructionSourcePrompt,
  instructionSyncPrompt,
  initPlanPrompt,
} from "../../../workspace-initialization-interaction-live.js";

export const sampleAsks: ReadonlyArray<{
  readonly name: string;
  readonly ask: (size: TerminalSize, theme: Prompt.Theme) => Prompt.Prompt<unknown>;
}> = [
  {
    name: "agents",
    ask: ({ rows }) =>
      selectAgentsPrompt(
        {
          allAgents: [
            AGENT_DESCRIPTORS["claude-code"],
            AGENT_DESCRIPTORS.codex,
            AGENT_DESCRIPTORS.cursor,
            AGENT_DESCRIPTORS["opencode"],
            ...Object.values(AGENT_DESCRIPTORS).filter(
              ({ id }) => !["claude-code", "codex", "cursor", "opencode"].includes(id),
            ),
          ],
          detectedIds: ["claude-code", "codex", "cursor", "opencode"],
          projectDetectedIds: ["claude-code", "codex"],
          userDetectedIds: ["cursor", "opencode"],
          suggestedIds: ["claude-code", "codex"],
          configuredIds: [],
        },
        rows,
      ),
  },
  { name: "apply-changes", ask: () => applyChangesPrompt("Install @acme/skills/review") },
  { name: "apply-setup", ask: () => initPlanPrompt(2) },
  { name: "apply-without-agents", ask: () => initPlanPrompt(0) },
  { name: "instruction-file", ask: () => customSourcePrompt },
  {
    name: "instruction-source",
    ask: ({ rows }) =>
      instructionSourcePrompt(
        "AGENTS.md",
        [
          { fileName: "AGENTS.md", exists: true, lines: 128 },
          { fileName: "CLAUDE.md", exists: true, lines: 64 },
        ],
        rows,
      ),
  },
  {
    name: "sync-instructions",
    ask: () =>
      instructionSyncPrompt({
        enabled: true,
        defaultFileName: "AGENTS.md",
        targetFiles: ["AGENTS.md", "CLAUDE.md"],
      }),
  },
  {
    name: "toolkit",
    ask: (size, theme) =>
      extensionSelection(
        [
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
        ],
        size,
        theme,
      ).prompt,
  },
];
