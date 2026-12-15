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

export const antigravityCliAgent = {
  id: "antigravity-cli",
  name: "Antigravity CLI",
  vendor: "Google",
  homepage: "https://antigravity.google/product/antigravity-cli",
  interfaces: ["cli"],
  family: "google",
  profile: antigravityProfile("CLI"),
  rootDir: null,
  lifecycle: { state: "active" },
  detection: {
    project: { markers: [] },
    user: {
      markers: [
        {
          kind: "dir",
          path: "~/.gemini/antigravity-cli",
          signal: "definitive",
          note: "CLI data directory.",
        },
        { kind: "executable", name: "agy", signal: "definitive", note: "CLI on PATH." },
      ],
    },
  },
  docs: [{ label: "Antigravity CLI", url: "https://antigravity.google/docs/cli/overview/" }],
  capabilities: {
    skill: antigravitySkills("CLI"),
    "mcp-server": antigravityMcp,
    subagent: antigravitySubagents,
    hook: antigravityHooks,
  },
  instructions: antigravityInstructions,
  permissions: antigravityPermissions("CLI"),
} as const satisfies Agent;
