import { listSkills, type SkillListRow } from "@agentxm/workspace-features/inspection";
import { type ViewColumn } from "../../screen/index.js";
import { inventoryActivation, agentOutcomesColumn, inventoryLifecycle } from "../inventory-view.js";
import { inventoryList, makePerTypeListCommand } from "../shared/list-command.js";

const SkillListColumns = [
  { header: "Name", role: "name", priority: "required", value: (row: SkillListRow) => row.name },
  {
    header: "Management",
    priority: "required",
    value: (row: SkillListRow) => inventoryLifecycle(row),
  },
  {
    header: "Activation",
    priority: "required",
    value: (row: SkillListRow) => inventoryActivation(row),
  },
  { header: "Type", priority: "optional", value: (row: SkillListRow) => row.sourceType },
  {
    header: "Observed agents",
    priority: "optional",
    value: (row: SkillListRow) => (row.observedAgents ?? []).join(", ") || "none",
  },
  {
    header: "Configured agents",
    priority: "required",
    value: (row: SkillListRow) => (row.configuredAgents ?? []).join(", ") || "none",
  },
  agentOutcomesColumn,
] satisfies ReadonlyArray<ViewColumn<SkillListRow>>;

const { handler, command } = makePerTypeListCommand({
  type: "skill",
  ...inventoryList("skill", (agents) => listSkills({ agents })),
  columns: SkillListColumns,
});

export const handleList = handler;
export const listCommand = command;
