import { type FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

export const INITIALIZE_WORKSPACE = {
  description: "Initialize this workspace",
  invocation: { command: ["init"], arguments: [] },
} as const satisfies FailureSuggestedAction;

export const INSPECT_INSTALLED = {
  description: "Inspect installed extensions",
  invocation: { command: ["list"], arguments: [] },
} as const satisfies FailureSuggestedAction;
