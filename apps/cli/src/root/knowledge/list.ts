import * as Effect from "effect/Effect";
import { ListKnowledge } from "@agentxm/workspace-features/inspection";
import { inspectionFailureToAppError } from "../../feature-errors.js";
import { makePerTypeListCommand } from "../shared/list-command.js";

export const { command: listCommand } = makePerTypeListCommand({
  type: "knowledge",
  query: (agents) =>
    ListKnowledge.query({ agents }).pipe(Effect.mapError(inspectionFailureToAppError)),
});
