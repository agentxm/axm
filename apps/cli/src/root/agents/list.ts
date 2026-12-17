import { withLiveOperation } from "../../operation-lifecycle.js";
import { Param, Command, Flag } from "effect/cli";
import * as Effect from "effect/Effect";
import { recoverySwitch } from "@agentxm/workspace-kernel/operations";
import {
  ConfigureAgents,
  ConfiguredAgentInventorySchema,
  type ConfiguredAgentInventory,
} from "@agentxm/workspace-features/configuration";
import {
  emitResult,
  count,
  inventoryDoc,
  suggestionsDoc,
  ABSENT,
  type ViewColumn,
} from "../../screen/index.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { readOnlyCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";
import { lifecycleCell } from "./lifecycle-cell.js";
import { withRuntime, withWorkspace } from "../../runtime.js";
import { suggestionsForCurrentWorkspace } from "../shared/scoped-command.js";
import { failureToAppError } from "../../app-error/conversions.js";

export interface AgentsListArgs {
  readonly detected: boolean;
  readonly available: boolean;
}

/**
 * The name this command's machine document is registered under in
 * `machine-output-contracts.ts`. The document itself is the configuration
 * feature's typed inventory; the registry names it, so the name stays.
 */
export const AgentsListOutputSchema = ConfiguredAgentInventorySchema;

type AgentListItem = ConfiguredAgentInventory["items"][number];

const AgentListColumns = [
  { header: "ID", role: "name", priority: "required", value: (row: AgentListItem) => row.id },
  {
    header: "Kind",
    priority: "optional",
    value: (row: AgentListItem) => row.kind,
    whenUniform: (row: AgentListItem) =>
      row.kind === "configurable" ? undefined : "Hosted agents",
  },
  { header: "Agent", priority: "required", value: (row: AgentListItem) => row.name },
  {
    header: "Configured",
    priority: "required",
    value: (row: AgentListItem) => (row.configured ? "yes" : "no"),
  },
  {
    header: "Detected",
    priority: "required",
    value: (row: AgentListItem) =>
      row.projectDetected
        ? row.userDetected
          ? "both"
          : "project"
        : row.userDetected
          ? "user"
          : "no",
  },
  {
    header: "Instructions",
    priority: "required",
    value: (row: AgentListItem) => row.instructions?.replaceAll("-", " ") ?? ABSENT,
  },
  {
    header: "Lifecycle",
    priority: "optional",
    value: (row: AgentListItem) => lifecycleCell(row.id),
  },
] satisfies ReadonlyArray<ViewColumn<AgentListItem>>;

export const handleAgentsList = Effect.fn("Agents.list")(function* (args: AgentsListArgs) {
  const inventory = yield* withLiveOperation(
    { name: "List coding agents", mode: "query" },
    ConfigureAgents.list({
      detected: args.detected,
      available: args.available,
    }).pipe(Effect.mapError(failureToAppError)),
  );

  const needsAttention = ({ instructions }: AgentListItem) =>
    instructions !== null && instructions !== "manual" && instructions !== "ok";
  const affected = inventory.items.filter(needsAttention);
  const suggestions = yield* suggestionsForCurrentWorkspace(
    affected.length > 0
      ? [
          {
            description: "Inspect instruction files",
            invocation: { command: ["instructions", "status"], arguments: [] },
          },
        ]
      : inventory.items.length === 0 && !args.available
        ? [
            {
              description: "See supported agents",
              invocation: {
                command: ["agents", "list"],
                arguments: [recoverySwitch("--available", true)],
              },
            },
          ]
        : [],
  );

  yield* emitResult(
    inventory,
    ConfiguredAgentInventorySchema,
    () => [
      ...inventoryDoc({
        rows: inventory.items,
        columns: AgentListColumns,
        mark: (row) => (needsAttention(row) ? "warn" : undefined),
        summary: [
          count(inventory.items.length, "coding agent"),
          `${String(inventory.items.filter((row) => row.configured).length)} configured`,
          ...(affected.length === 0
            ? []
            : [`Check instructions for ${count(affected.length, "agent")}`]),
        ],
        empty: {
          statement: args.detected
            ? "No coding agents detected"
            : args.available
              ? "No coding agents available"
              : "No coding agents configured or detected",
        },
      }),
      ...suggestionsDoc(suggestions),
    ],
    { suggestions },
  );
});

const listConfig = {
  scope: scopeFlag,
  detected: Flag.Boolean("detected").pipe(
    Param.withDescription("Show detected agents only"),
    Param.withDefault(false),
  ),
  available: Flag.Boolean("available").pipe(
    Param.withDescription("Show every catalog agent ID, including hosted agents"),
    Param.withDefault(false),
  ),
} as const;

export const listCommand = Command.make("list", listConfig, ({ scope, detected, available }) =>
  handleAgentsList({ detected, available }).pipe(
    withWorkspace({ scope, allowUninitialized: true }),
    withRuntime(),
  ),
).pipe(
  withArgvTracking(listConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription("List coding-agent harnesses configured for AXM"),
  Command.withExamples([
    { command: "axm agents list", description: "Show configured and detected coding agents" },
    { command: "axm agents list --available", description: "Show every supported agent ID" },
    { command: "axm agents list --detected", description: "Show detected coding agents" },
  ]),
);
