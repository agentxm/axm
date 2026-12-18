import { writeResult, Output } from "../../screen/index.js";
import * as Effect from "effect/Effect";
import { Param, Command, Flag } from "effect/cli";
import { ExportLock } from "@agentxm/workspace-features/inspection";
import { scopeFlag } from "../../cli-flags/scope-flag.js";
import { withArgvTracking } from "../../cli-runtime/index.js";

import { inspectionFailureToAppError } from "../../feature-errors.js";
import { withRuntime, withWorkspace } from "../../runtime.js";

import {
  groupCapabilities,
  readOnlyCapabilities,
  withCommandCapabilities,
} from "../shared/command-capabilities.js";

const handleLockExport = Effect.fn("Lock.export")(function* () {
  const content = yield* ExportLock.query().pipe(Effect.mapError(inspectionFailureToAppError));
  yield* writeResult(yield* Output, content);
});

const exportConfig = {
  scope: scopeFlag,
  format: Flag.Literals("format", ["cyclonedx"]).pipe(
    Param.withDescription("Export format (CycloneDX JSON 1.6)"),
  ),
};

const exportCommand = Command.make("export", exportConfig, ({ scope }) =>
  handleLockExport().pipe(withWorkspace({ scope, allowUninitialized: true }), withRuntime()),
).pipe(
  withArgvTracking(exportConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription(
    "Export external dependencies from the lockfile as an offline SBOM. Writes CycloneDX JSON directly to stdout. This does not verify authenticity, show which extensions are active, or cover every runtime dependency.",
  ),
  Command.withExamples([
    {
      command: "axm lock export --format cyclonedx",
      description: "Export the project's locked dependencies",
    },
  ]),
);

export const lockCommand = Command.make("lock").pipe(
  withCommandCapabilities(groupCapabilities),
  Command.withDescription("Inspect external dependencies in the lockfile"),
  Command.withExamples([
    {
      command: "axm lock export --format cyclonedx",
      description: "Export the list of locked dependencies",
    },
  ]),
  Command.withSubcommands([exportCommand]),
);
