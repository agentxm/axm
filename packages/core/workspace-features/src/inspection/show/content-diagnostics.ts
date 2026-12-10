import { changedWorkspaceContent } from "@agentxm/workspace-kernel/workspace-state";
import * as Effect from "effect/Effect";

export const inspectionReadDiagnostics = Effect.map(changedWorkspaceContent, (paths) =>
  paths.map((path) => ({
    code: "inspection-read-changed" as const,
    source: "inspection" as const,
    path,
    message:
      "Content or an alias changed during this inspection; the answer contains bounded observations and is not a transactional snapshot.",
  })),
);
