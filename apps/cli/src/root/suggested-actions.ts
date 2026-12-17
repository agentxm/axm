import { type FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

export const INSPECT_INSTALLED = {
  description: "Inspect installed extensions",
  invocation: { command: ["list"], arguments: [] },
} as const satisfies FailureSuggestedAction;
