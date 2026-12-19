import { emitResult } from "../../screen/index.js";

import * as Effect from "effect/Effect";
import { Param, Command, Flag } from "effect/cli";

import { makeAppError } from "../../app-error/index.js";

import { observeUnit } from "@agentxm/workspace-kernel/operations";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { readOnlyCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import {
  installableExtensionTypes,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  ExtensionListDocumentSchema,
  ListExtensions,
} from "@agentxm/workspace-features/inspection";

import { inspectionFailureToAppError } from "../../feature-errors.js";
import { inventoryAgentFlag, inventoryOutput } from "../shared/list-command.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { withRuntime, withWorkspace } from "../../runtime.js";

export interface ListHandlerArgs {
  readonly byPack?: boolean;
  readonly types: ReadonlyArray<InstallableExtensionType>;
  readonly agents?: ReadonlyArray<string>;
  readonly outdated: boolean;
  readonly deprecated: boolean;
  readonly archived: boolean;
}

export const handleList = Effect.fn("List.handle")(function* (args: ListHandlerArgs) {
  if (args.outdated && (args.deprecated || args.archived)) {
    return yield* makeAppError({
      code: "usage",
      detail: "--outdated cannot be combined with --deprecated or --archived",
    });
  }
  const filter = args.outdated
    ? "outdated"
    : args.deprecated && args.archived
      ? "lifecycle"
      : args.deprecated
        ? "deprecated"
        : args.archived
          ? "archived"
          : "all";
  const selection = {
    types: [...new Set(args.types)],
    agents: [...new Set(args.agents)],
  };
  const document = yield* withLiveOperation(
    { name: "List extensions and MCP connections", mode: "query" },
    observeUnit(
      {
        id: filter === "all" ? "inventory" : "assessment",
        label:
          filter === "all"
            ? "inventory"
            : `${filter === "outdated" ? "update" : "lifecycle"} status`,
      },
      ListExtensions.query({ ...selection, filter }).pipe(
        Effect.mapError(inspectionFailureToAppError),
      ),
    ),
  );
  const { human, suggestions } = yield* inventoryOutput(document, {
    ...selection,
    byPack: args.byPack === true,
    ...(document.coverage === undefined ? {} : { coverage: document.coverage }),
  });
  yield* emitResult(document, ExtensionListDocumentSchema, human, { suggestions });
});

const listConfig = {
  scope: scopeFlag,
  agent: inventoryAgentFlag("entries"),
  byPack: Flag.Boolean("by-pack").pipe(
    Param.withDescription(
      "Group by pack, with separate groups for direct installs and inline MCP connections",
    ),
    Param.withDefault(false),
  ),
  type: Flag.Literals("type", [...installableExtensionTypes]).pipe(
    Param.withDescription("Restrict to this extension type"),
    Flag.atLeast(0),
  ),
  outdated: Flag.Boolean("outdated").pipe(
    Param.withDescription(
      "List available updates, releases held by minimum age and unknown update status",
    ),
    Param.withDefault(false),
  ),
  deprecated: Flag.Boolean("deprecated").pipe(
    Param.withDescription("List deprecated installations; combines with --archived as a union"),
    Param.withDefault(false),
  ),
  archived: Flag.Boolean("archived").pipe(
    Param.withDescription("List archived installations; combines with --deprecated as a union"),
    Param.withDefault(false),
  ),
} as const;

export const listCommand = Command.make(
  "list",
  listConfig,
  ({ scope, type, agent, byPack, outdated, deprecated, archived }) =>
    handleList({ types: type, agents: agent, byPack, outdated, deprecated, archived }).pipe(
      withWorkspace({ scope, allowUninitialized: true }),
      withRuntime(),
    ),
).pipe(
  withArgvTracking(listConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription("List local extensions and MCP connections"),
  Command.withShortDescription("List extensions and MCP connections"),
  Command.withExamples([
    { command: "axm list", description: "List the local project inventory" },
    { command: "axm list --by-pack", description: "See which extensions each pack contributes" },
    { command: "axm list --type skill", description: "List only skills" },
    {
      command: "axm list --agent codex --outdated",
      description: "Check for updates to extensions found in or configured for Codex",
    },
    { command: "axm list --outdated", description: "Check installed extensions for updates" },
    { command: "axm list --deprecated", description: "Check for deprecated extensions" },
    { command: "axm list --archived", description: "Check for archived extensions" },
    {
      command: "axm list --deprecated --archived",
      description: "Find deprecated or archived extensions",
    },
    {
      command: "axm list --scope user",
      description: "List user-level extensions and MCP connections",
    },
  ]),
);
