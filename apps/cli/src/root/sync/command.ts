import { Param, Argument, Command, Flag } from "effect/cli";

import { withArgvTracking } from "../../cli-runtime/index.js";
import {
  discardModifiedFlag,
  ignoreReleaseAgeFlag,
  replaceUnrecordedFlag,
} from "../../cli-flags/index.js";
import { CATALOG_EXTENSION_TYPES } from "@agentxm/extension-model/unstable/extension-types";
import { SyncWorkspace } from "@agentxm/workspace-features/sync";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import {
  withProjectionOutputPosture,
  withReleaseAgePosture,
  withRuntime,
  withWorkspace,
} from "../../runtime.js";
import {
  previewCapabilityFlag,
  previewableCapabilities,
  withCommandCapabilities,
} from "../shared/command-capabilities.js";
import { handleSync } from "./handler.js";

const syncConfig = {
  target: Argument.String("extension").pipe(
    Param.withDescription("Extension or pack to sync, including its members"),
    Argument.optional,
  ),
  // Pack is a container, not a directly materialized extension. Explicit pack
  // roots expand to their member closure; type-filtered sync dispatches only
  // the non-container types derived from the canonical capability table.
  type: Flag.Literals("type", [...CATALOG_EXTENSION_TYPES]).pipe(
    Param.withDescription("Restrict to this extension type"),
    Flag.atLeast(0),
  ),
  scope: scopeFlag,
  preview: previewCapabilityFlag(),
  failOnChange: Flag.Boolean("fail-on-change").pipe(
    Param.withDescription("Exit 1 if the preview finds changes"),
    Param.withDefault(false),
  ),
  ignoreReleaseAge: ignoreReleaseAgeFlag,
  replaceUnrecorded: replaceUnrecordedFlag,
  discardModified: discardModifiedFlag,
} as const;

export const syncCommand = Command.make(
  "sync",
  syncConfig,
  ({
    target,
    type,
    scope,
    preview,
    failOnChange,
    ignoreReleaseAge,
    replaceUnrecorded,
    discardModified,
  }) =>
    handleSync({ target, types: type, preview, failOnChange }).pipe(
      withReleaseAgePosture(ignoreReleaseAge),
      withProjectionOutputPosture({ replaceUnrecorded, discardModified }),
      withWorkspace(
        scope,
        failOnChange && !preview ? undefined : SyncWorkspace.targetFailure(target),
      ),
      withRuntime(),
    ),
).pipe(
  withArgvTracking(syncConfig),
  withCommandCapabilities(previewableCapabilities("workspace")),
  Command.withDescription("Sync workspace files with your configuration"),
  Command.withExamples([
    {
      command: "axm sync",
      description: "Rebuild managed workspace files",
    },
    {
      command: "axm sync --preview",
      description: "See what would change without writing files",
    },
    {
      command: "axm sync --preview --fail-on-change",
      description: "Fail CI if syncing would make changes",
    },
    {
      command: "axm sync @acme/packs/frontend-tools --preview",
      description: "Preview changes to one pack and its members",
    },
    {
      command: "axm sync --type skill",
      description: "Sync only configured skills",
    },
    {
      command: "axm sync --scope user",
      description: "Sync the user-scope workspace",
    },
    {
      command: "axm sync --json",
      description: "Emit the sync result as JSON",
    },
  ]),
);
