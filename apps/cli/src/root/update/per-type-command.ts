/** Generate the seven typed update routes over one configured workspace sweep. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Param, Argument, Command, Flag } from "effect/cli";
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
  withProjectionOutputPosture,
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

export const updateDescription =
  "Update selected extensions within their configured constraints. Exact pins stay fixed. Interactive updates offer to review deprecated extensions. An unchanged result covers only the selected resolution and intent. Use axm check for diagnostics and axm sync for reconciliation.";

export const makePerTypeUpdateCommand = (type: WorkspaceUpdatableType) => {
  const { route, noun, exampleName } = extensionTypePresentation(type);
  const config = {
    source: Flag.String("source").pipe(
      Param.withDescription(
        `Update only ${noun.plural} whose source is this registry FQN, Git locator, or path`,
      ),
      Flag.optional,
    ),
    name: Argument.String("name").pipe(
      Param.withDescription("Installed name or glob; omit to update all"),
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
        type: Option.some(type),
        planName: `Update ${noun.plural}`,
        planDescription: Option.some(`Update configured ${noun.plural}`),
        flags: { preview, reinstall },
        selector: { resourceType: type, source, nameFilters: name },
      }).pipe(
        withProjectionOutputPosture({ replaceUnrecorded, discardModified }),
        withWorkspace(scope),
        Effect.flatMap(offerMigrationReview(scope)),
        withReleaseAgePosture(ignoreReleaseAge),
        withRuntime(),
      ),
  ).pipe(
    withArgvTracking(config),
    withCommandCapabilities(previewableCapabilities("workspace", { trust: ["publisher-change"] })),
    Command.withDescription(updateDescription),
    Command.withShortDescription(`Update configured ${noun.plural} within their constraints`),
    Command.withExamples([
      { command: `axm ${route} update`, description: `Update configured ${noun.plural}` },
      {
        command: `axm ${route} update ${exampleName}`,
        description: `Update one ${noun.singular} by name`,
      },
      {
        command: `axm ${route} update --source owner/repo`,
        description: `Update ${noun.plural} from one source`,
      },
      {
        command: `axm ${route} update --reinstall --preview`,
        description: "Preview reacquisition of the locked content",
      },
    ]),
  );
};
