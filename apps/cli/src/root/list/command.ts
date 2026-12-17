import { emitDocument, writeResult, Output } from "../../screen/index.js";

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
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
  type ExtensionListDocument,
} from "@agentxm/workspace-features/inspection";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";

import { inspectionFailureToAppError } from "../../feature-errors.js";
import { inventoryDiagnosticsDoc } from "../inventory-view.js";
import { listDoc } from "./view.js";
import { Verbosity } from "../../cli-flags/index.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { withRuntime, withWorkspace } from "../../runtime.js";

export interface ListHandlerArgs {
  readonly types: ReadonlyArray<InstallableExtensionType>;
  readonly outdated: boolean;
  readonly deprecated: boolean;
  readonly archived: boolean;
}

/** Where an empty unfiltered inventory stands: no workspace, or one with nothing installed. */
const emptyInventory = Effect.fn("List.emptyInventory")(function* () {
  const location = yield* WorkspaceLocation;
  const fs = yield* FileSystem.FileSystem;
  if (location.scope === "user") return "empty-user" as const;
  const initialized = yield* fs.exists(location.settingsPath).pipe(
    // An unreadable settings path is not a workspace this command can list.
    Effect.orElseSucceed(() => false),
  );
  return initialized ? ("empty-project" as const) : ("no-workspace" as const);
});

export const handleList = Effect.fn("List.handle")(function* (args: ListHandlerArgs) {
  if (args.outdated && (args.deprecated || args.archived)) {
    return yield* makeAppError({
      code: "usage",
      detail: "--outdated cannot be combined with --deprecated or --archived",
    });
  }
  const screen = yield* Output;
  const filter = args.outdated
    ? "outdated"
    : args.deprecated && args.archived
      ? "lifecycle"
      : args.deprecated
        ? "deprecated"
        : args.archived
          ? "archived"
          : "all";
  const result = yield* withLiveOperation(
    { name: "List extensions", mode: "query" },
    observeUnit(
      {
        id: filter === "all" ? "inventory" : "assessment",
        label:
          filter === "all"
            ? "inventory"
            : `${filter === "outdated" ? "update" : "lifecycle"} status`,
      },
      ListExtensions.query({
        types: args.types,
        filter,
      }).pipe(Effect.mapError(inspectionFailureToAppError)),
    ),
  );
  const document: ExtensionListDocument = result.document;
  if (screen.machine) {
    yield* emitDocument(screen, document, ExtensionListDocumentSchema);
    return;
  }
  const coverage = document.coverage;
  const emptyState =
    result.items.length === 0 && filter === "all" ? yield* emptyInventory() : undefined;
  yield* writeResult(
    screen,
    listDoc({
      items: result.items,
      verbose: (yield* Verbosity).isAtLeast("verbose"),
      filter,
      ...(coverage === undefined ? {} : { coverage }),
      ...(emptyState === undefined ? {} : { emptyState }),
      conditions: inventoryDiagnosticsDoc(document),
    }),
  );
});

const listConfig = {
  scope: scopeFlag,
  type: Flag.Literals("type", [...installableExtensionTypes]).pipe(
    Param.withDescription("Restrict to this extension type"),
    Flag.atLeast(0),
  ),
  outdated: Flag.Boolean("outdated").pipe(
    Param.withDescription(
      "List available updates and installations whose update status is unknown",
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
  ({ scope, type, outdated, deprecated, archived }) =>
    handleList({ types: type, outdated, deprecated, archived }).pipe(
      withWorkspace({ scope, allowUninitialized: true }),
      withRuntime(),
    ),
).pipe(
  withArgvTracking(listConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription("List extensions across all types"),
  Command.withShortDescription("List installed extensions"),
  Command.withExamples([
    { command: "axm list", description: "List the local project inventory" },
    { command: "axm list --type skill", description: "List only skills" },
    { command: "axm list --outdated", description: "Check installed extensions for updates" },
    { command: "axm list --deprecated", description: "Check for deprecated extensions" },
    { command: "axm list --archived", description: "Check for archived extensions" },
    {
      command: "axm list --deprecated --archived",
      description: "Find deprecated or archived extensions",
    },
    { command: "axm list --scope user", description: "List user-level extensions" },
  ]),
);
