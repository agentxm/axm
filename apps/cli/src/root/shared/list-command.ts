/** Root and type-specific lists share presentation, while each query retains its machine schema. */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import { WorkspaceLocation } from "@agentxm/workspace-kernel/workspace-state";
import { Param, Command } from "effect/cli";

import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  ExtensionInventoryDocumentSchema,
  type ExtensionInventoryDocument,
} from "@agentxm/workspace-features/inspection";

import { agentFlag, Verbosity } from "../../cli-flags/index.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { withArgvTracking, type ExpectedCliError } from "../../cli-runtime/index.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { withRuntime, withWorkspace } from "../../runtime.js";
import { emitResult } from "../../screen/index.js";
import { extensionTypePresentation } from "../extension-type-presentation.js";
import { inventoryDiagnosticsDoc } from "../inventory-view.js";
import { listDoc, listSuggestions, type ListSelection } from "../list/view.js";
import { suggestionsForCurrentWorkspace } from "./scoped-command.js";
import { readOnlyCapabilities, withCommandCapabilities } from "./command-capabilities.js";

/** Distinguish an absent project from an initialized workspace with no matching rows. */
const emptyWorkspace = Effect.fn("List.emptyWorkspace")(function* () {
  const location = yield* WorkspaceLocation;
  if (location.scope === "user") return "empty-user" as const;
  const fs = yield* FileSystem.FileSystem;
  const initialized = yield* fs
    .exists(location.settingsPath)
    .pipe(Effect.orElseSucceed(() => false));
  return initialized ? ("empty-project" as const) : ("no-workspace" as const);
});

export const inventoryOutput = Effect.fn("List.output")(function* (
  document: ExtensionInventoryDocument,
  selection: ListSelection,
) {
  const options = {
    ...selection,
    filter: document.filter,
    items: document.items,
    ...(document.items.length === 0 && document.filter === "all"
      ? { emptyState: yield* emptyWorkspace() }
      : {}),
  };
  const suggestions = yield* suggestionsForCurrentWorkspace(listSuggestions(options));
  const verbose = (yield* Verbosity).isAtLeast("verbose");
  const human = () =>
    listDoc({
      ...options,
      verbose,
      next: suggestions,
      nativeLocations: document.nativeLocations,
      nativeLocationCounts: document.nativeLocationCounts,
      conditions: inventoryDiagnosticsDoc(
        document,
        selection.types?.length === 1 && selection.types[0]
          ? extensionTypePresentation(selection.types[0]).noun.singular
          : "extension",
      ),
    });
  return { human, suggestions };
});

export const makePerTypeListCommand = <E extends ExpectedCliError, R>(definition: {
  readonly type: InstallableExtensionType;
  readonly query: (
    agents: ReadonlyArray<string>,
  ) => Effect.Effect<{ readonly document: ExtensionInventoryDocument }, E, R>;
  readonly schema?: typeof ExtensionInventoryDocumentSchema;
}) => {
  const { route, noun } = extensionTypePresentation(definition.type);
  const handler = Effect.fn(`${route}.list`)(function* (
    args: { readonly agents: ReadonlyArray<string> } = { agents: [] },
  ) {
    const { document } = yield* withLiveOperation(
      { name: `List ${noun.plural}`, mode: "query" },
      definition.query(args.agents),
    );
    const { human, suggestions } = yield* inventoryOutput(document, {
      types: [definition.type],
      agents: args.agents,
    });
    yield* emitResult(document, definition.schema ?? ExtensionInventoryDocumentSchema, human, {
      suggestions,
    });
  });
  const scope = scopeFlag;
  const description = `List detected ${noun.plural} and how AXM manages them`;
  const examples = [
    { command: `axm ${route} list`, description: `Inventory detected ${noun.plural}` },
    { command: `axm ${route} list --scope user`, description: `Check user-level ${noun.plural}` },
  ];

  const config = {
    scope,
    agent: agentFlag.pipe(
      Param.withDescription(
        `Show only ${noun.plural} observed by or configured for any of these coding agents`,
      ),
    ),
  } as const;
  const command = Command.make("list", config, ({ scope, agent }) =>
    handler({ agents: agent }).pipe(
      withWorkspace({ scope, allowUninitialized: true }),
      withRuntime(),
    ),
  ).pipe(
    withArgvTracking(config),
    withCommandCapabilities(readOnlyCapabilities()),
    Command.withDescription(description),
    Command.withExamples([
      ...examples,
      {
        command: `axm ${route} list --agent claude-code`,
        description: `See ${noun.plural} for a specific agent`,
      },
    ]),
  );
  return { handler, command };
};
