import { listPacks, type PackListRow } from "@agentxm/workspace-features/inspection";
import { type ViewColumn } from "../../screen/index.js";
import { agentOutcomesColumn, inventoryLifecycle } from "../inventory-view.js";
import { inventoryList, makePerTypeListCommand } from "../shared/list-command.js";

const PackListColumns = [
  { header: "Name", role: "name", priority: "required", value: (row: PackListRow) => row.name },
  {
    header: "Management",
    priority: "required",
    value: (row: PackListRow) => inventoryLifecycle(row),
  },
  { header: "Owner", value: (row: PackListRow) => row.owner },
  { header: "Version", priority: "required", value: (row: PackListRow) => row.version },
  { header: "Source", value: (row: PackListRow) => row.source },
  agentOutcomesColumn,
] satisfies ReadonlyArray<ViewColumn<PackListRow>>;

const { command } = makePerTypeListCommand({
  type: "pack",
  ...inventoryList("pack", (agents) => listPacks({ agents })),
  columns: PackListColumns,
});

export const listCommand = command;
