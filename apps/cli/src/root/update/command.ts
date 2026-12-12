import * as Effect from "effect/Effect";
import { Param, Argument, Command } from "effect/cli";

import {
  discardModifiedFlag,
  ignoreReleaseAgeFlag,
  reinstallFlag,
  replaceUnrecordedFlag,
} from "../../cli-flags/index.js";
import { withArgvTracking } from "../../cli-runtime/index.js";

import { offerMigrationReview } from "../migrate/review.js";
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
import { handleUpdate } from "./handler.js";

const updateConfig = {
  source: Argument.String("extension").pipe(
    Param.withDescription("Full extension name. Use @version to constrain a registry update"),
    Argument.optional,
  ),
  scope: scopeFlag,
  reinstall: reinstallFlag,
  preview: previewCapabilityFlag(),
  ignoreReleaseAge: ignoreReleaseAgeFlag,
  replaceUnrecorded: replaceUnrecordedFlag,
  discardModified: discardModifiedFlag,
} as const;

export const updateCommand = Command.make(
  "update",
  updateConfig,
  ({ source, scope, reinstall, preview, ignoreReleaseAge, replaceUnrecorded, discardModified }) =>
    handleUpdate({ source, reinstall, preview }).pipe(
      withProjectionOutputPosture({ replaceUnrecorded, discardModified }),
      withWorkspace(scope),
      Effect.flatMap(offerMigrationReview(scope)),
      withReleaseAgePosture(ignoreReleaseAge),
      withRuntime(),
    ),
).pipe(
  withArgvTracking(updateConfig),
  withCommandCapabilities(previewableCapabilities("workspace", { trust: ["publisher-change"] })),
  Command.withDescription(
    "Update installed extensions within their configured version constraints. Exact pins stay fixed. Interactive updates offer to review deprecated extensions.",
  ),
  Command.withShortDescription("Update installed extensions within their version constraints"),
  Command.withExamples([
    {
      command: "axm update --preview",
      description: "Preview updates without applying them",
    },
    {
      command: "axm update",
      description: "Update all configured extensions in the current workspace",
    },
    {
      command: "axm update @acme/skills/code-review",
      description: "Update one installed extension",
    },
    {
      command: "axm update @acme/hooks/session-audit@^1.2.0",
      description: "Update a registry extension within a version constraint",
    },
    {
      command: "axm update @acme/skills/code-review --ignore-release-age",
      description: "Review and bypass minimum release age for one targeted update",
    },
  ]),
);
