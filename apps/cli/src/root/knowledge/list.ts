import * as Effect from "effect/Effect";
import {
  KnowledgeListQueryResultSchema,
  ListKnowledge,
  type KnowledgeListRow,
} from "@agentxm/workspace-features/inspection";
import type { KnowledgeInstructionEntryResolution } from "@agentxm/workspace-kernel/projection";

import { inspectionFailureToAppError } from "../../feature-errors.js";
import { ABSENT, count, type ViewColumn } from "../../screen/index.js";
import { agentOutcomesColumn, inventoryLifecycle } from "../inventory-view.js";
import { makePerTypeListCommand } from "../shared/list-command.js";

const renderInstructionEntry = (
  resolution: KnowledgeInstructionEntryResolution | undefined,
): string =>
  resolution === undefined
    ? ABSENT
    : `${resolution.included ? "included" : "excluded"} (${resolution.reason})`;

const BundleColumns = [
  {
    header: "Bundle",
    role: "name",
    priority: "required",
    value: (row: KnowledgeListRow) => row.name,
  },
  {
    header: "Management",
    priority: "required",
    value: (row: KnowledgeListRow) => inventoryLifecycle({ lifecycle: row.management }),
  },
  { header: "Source", priority: "optional", value: (row: KnowledgeListRow) => row.sourceRoot },
  {
    header: "Instruction entry",
    priority: "optional",
    value: (row: KnowledgeListRow) => renderInstructionEntry(row.instructionEntry),
  },
  agentOutcomesColumn,
] satisfies ReadonlyArray<ViewColumn<KnowledgeListRow>>;

const { command } = makePerTypeListCommand({
  type: "knowledge",
  query: (agents) =>
    ListKnowledge.query({ agents }).pipe(Effect.mapError(inspectionFailureToAppError)),
  schema: KnowledgeListQueryResultSchema,
  columns: BundleColumns,
  summary: (_document, rows) => [count(rows.length, "knowledge bundle")],
});

export const listCommand = command;
