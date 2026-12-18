/** A typed list restricts the local inventory before projecting its public facts. */
import * as Effect from "effect/Effect";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { WorkspaceRecords, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { buildInventoryDocument } from "../inventory-document.js";

export const listByType = Effect.fn("Inspection.listByType")(function* (request: {
  readonly type: InstallableExtensionType;
  readonly agents?: ReadonlyArray<string> | undefined;
}) {
  const records = yield* WorkspaceRecords;
  const inventory = yield* records.getExtensionInventory(request.type, {
    agents: request.agents ?? [],
  });
  return yield* buildInventoryDocument(inventory);
}, workspaceQuery);
