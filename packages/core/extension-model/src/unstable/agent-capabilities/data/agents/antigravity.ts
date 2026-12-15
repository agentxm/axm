import type { Agent } from "../../schema.js";
import {
  antigravityHooks,
  antigravityInstructions,
  antigravityMcp,
  antigravityPermissions,
  antigravityProfile,
  antigravitySkills,
  antigravitySubagents,
} from "../antigravity.js";

export const antigravityAgent = {
  id: "antigravity",
  name: "Antigravity App",
  vendor: "Google",
  homepage: "https://antigravity.google",
  interfaces: ["desktop"],
  family: "google",
  profile: antigravityProfile("App"),
  rootDir: null,
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: {
      markers: [
        {
          kind: "dir",
          path: "~/.gemini/antigravity",
          signal: "definitive",
          note: "App data directory.",
        },
      ],
    },
  },
  docs: [{ label: "Antigravity App", url: "https://antigravity.google/docs/" }],
  capabilities: {
    skill: antigravitySkills("App"),
    "mcp-server": antigravityMcp,
    subagent: antigravitySubagents,
    hook: antigravityHooks,
  },
  instructions: antigravityInstructions,
  permissions: antigravityPermissions("App"),
} as const satisfies Agent;
