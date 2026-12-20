/** Generate the seven typed update routes over one configured workspace sweep. */
import * as Effect from "effect/Effect";
import { Param, Argument, Command, Flag } from "effect/cli";
import {
  extensionTypePluralSentenceLabels,
  extensionTypeSentenceLabels,
} from "@agentxm/extension-model/unstable/extensions";
import type { WorkspaceUpdatableType } from "@agentxm/workspace-features/lifecycle";

import {
  discardModifiedFlag,
  ignoreReleaseAgeFlag,
  reinstallFlag,
  replaceUnrecordedFlag,
} from "../../cli-flags/index.js";
import { offerMigrationReview } from "../migrate/review.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import {
  withManagedOutputOverrides,
  withReleaseAgePosture,
  withRuntime,
  withWorkspace,
} from "../../runtime.js";
import { extensionTypePresentation } from "../extension-type-presentation.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "../shared/command-capabilities.js";
import { handleWorkspaceUpdate } from "./workspace-update-handler.js";

const updateLimits =
  "Exact pins stay fixed. Interactive updates offer to review deprecated extensions. An unchanged result covers only the selected sources, versions, and settings. Use axm check --all to inspect local files and axm sync to restore managed files.";

export const updateDescription = `Update extensions within their configured version ranges. ${updateLimits}`;

export const makePerTypeUpdateCommand = (type: WorkspaceUpdatableType) => {
  const { route, exampleName } = extensionTypePresentation(type);
  const plural = extensionTypePluralSentenceLabels[route];
  const mcp = type === "mcp-server";
  const summary = mcp
    ? "Update the extensions that supply MCP connections"
    : `Update configured ${plural} within their constraints`;
  const config = {
    source: Flag.String("source").pipe(
      Param.withDescription("Filter by source. Omitted Git paths and refs match all values"),
      Flag.optional,
    ),
    name: Argument.String("name").pipe(
      Param.withDescription(
        mcp
          ? `Local connection name or glob. Omit to update all ${plural}`
          : "Installed name or glob; omit to update all",
      ),
      Argument.atLeast(0),
    ),
    scope: scopeFlag,
    reinstall: reinstallFlag,
    preview: previewCapabilityFlag(),
    ignoreReleaseAge: ignoreReleaseAgeFlag,
    replaceUnrecorded: replaceUnrecordedFlag,
    discardModified: discardModifiedFlag,
  } as const;
  return Command.make(
    "update",
    config,
    ({
      source,
      name,
      scope,
      reinstall,
      preview,
      ignoreReleaseAge,
      replaceUnrecorded,
      discardModified,
    }) =>
      handleWorkspaceUpdate({
        planName: `Update ${plural}`,
        flags: { preview, reinstall },
        selector: { resourceType: type, source, nameFilters: name },
      }).pipe(
        withManagedOutputOverrides({ replaceUnrecorded, discardModified }),
        withWorkspace(scope),
        Effect.flatMap(offerMigrationReview(scope)),
        withReleaseAgePosture(ignoreReleaseAge),
        withRuntime(),
      ),
  ).pipe(
    withArgvTracking(config),
    withCommandCapabilities(previewableCapabilities("workspace", { trust: ["publisher-change"] })),
    Command.withDescription(
      mcp
        ? `${summary} within their configured version ranges. Edit inline connections in axm.json and run axm sync to apply changes. ${updateLimits}`
        : updateDescription,
    ),
    Command.withShortDescription(summary),
    Command.withExamples([
      { command: `axm ${route} update`, description: `Update configured ${plural}` },
      {
        command: `axm ${route} update ${exampleName}`,
        description: mcp
          ? `Update an ${extensionTypeSentenceLabels[type]} by local connection name`
          : `Update one ${extensionTypeSentenceLabels[type]} by name`,
      },
      {
        command: `axm ${route} update --source owner/repo`,
        description: `Update ${plural} from one source`,
      },
      {
        command: `axm ${route} update --reinstall --preview`,
        description: "Preview reinstalling the locked version",
      },
    ]),
  );
};
