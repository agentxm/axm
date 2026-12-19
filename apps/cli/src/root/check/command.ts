import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Param, Command, Flag } from "effect/cli";
import {
  installableExtensionTypes,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  checkLocal,
  LocalCheckDocumentSchema,
  parseCheckSelection,
  type LocalCheckRequest,
} from "@agentxm/workspace-features/inspection";
import { resolveUserHome } from "@agentxm/workspace-kernel/workspace-state";
import { ExitCode, makeAppError } from "../../app-error/index.js";

import { Verbosity } from "../../cli-flags/index.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { inspectionFailureToAppError } from "../../feature-errors.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { emitResult } from "../../screen/index.js";
import { withRuntime, withWorkspace } from "../../runtime.js";
import { extensionTypePresentation } from "../extension-type-presentation.js";
import { readOnlyCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";
import { inspectionNavigation, localShowConfig, selectLocalInspection } from "../show/command.js";
import { suggestionsForCurrentWorkspace } from "../shared/scoped-command.js";
import { localCheckActions, localCheckDoc } from "./view.js";
import { localCheckOwners } from "./owners.js";

const handleLocalCheck = Effect.fn("Check.handle")(function* (request: LocalCheckRequest) {
  const userHome = yield* resolveUserHome();
  const result = yield* withLiveOperation(
    { name: "Assess local subjects", mode: "query" },
    checkLocal({ ...request, userHome }, localCheckOwners).pipe(
      Effect.catchTag("InvalidInspectionSelection", (failure) =>
        Effect.fail(makeAppError({ code: "usage", detail: failure.detail })),
      ),
      Effect.mapError(inspectionFailureToAppError),
    ),
    (document) => ({
      outcome: "completed",
      exitCode: document.verdict.ok ? ExitCode.Success : ExitCode.Issues,
    }),
  );
  const detailed = (yield* Verbosity).isAtLeast("verbose");
  const navigation = yield* inspectionNavigation(result.selection.requests, request.types);
  const expanded = result.scope.subjects.some((subject) => !subject.requested);
  const inspection = expanded
    ? yield* inspectionNavigation(result.inspection.requests, undefined)
    : navigation;
  const document = {
    ...result,
    selection: { ...result.selection, requests: navigation.requests },
    inspection: { ...result.inspection, requests: inspection.requests },
  };
  const suggestions = [
    ...navigation.suggestions,
    ...(yield* suggestionsForCurrentWorkspace(localCheckActions(result))),
  ];
  return yield* emitResult(
    document,
    LocalCheckDocumentSchema,
    () => localCheckDoc(result, detailed, suggestions),
    { suggestions },
  );
});

export const makeLocalCheckCommand = (type?: InstallableExtensionType) => {
  const route = type === undefined ? [] : [extensionTypePresentation(type).route];
  const config = {
    ...localShowConfig,
    checks: Flag.String("checks").pipe(
      Param.withDescription(
        "Choose compatibility, ownership, lint, convergence. Separate with commas. Default is all",
      ),
      Flag.optional,
    ),
    strict: Flag.Boolean("strict").pipe(
      Param.withDescription("Treat applicable warnings as failures"),
      Param.withDefault(false),
    ),
    ...(type === undefined
      ? {
          type: Flag.Literals("type", [...installableExtensionTypes]).pipe(
            Param.withDescription("Restrict local candidates to this extension type"),
            Flag.atLeast(0),
          ),
        }
      : {}),
  };
  return Command.make("check", config, (args) =>
    Effect.gen(function* () {
      const selection = yield* selectLocalInspection(args, route, "check");
      const checks = yield* Effect.fromResult(
        parseCheckSelection(Option.getOrUndefined(args.checks)),
      ).pipe(Effect.mapError((failure) => makeAppError({ code: "usage", detail: failure.detail })));
      return yield* handleLocalCheck({
        selection,
        checks,
        strict: args.strict,
        types: type === undefined ? (args.type ?? []) : [type],
        agents: args.agent,
      }).pipe(withWorkspace({ scope: args.scope, allowUninitialized: true }), withRuntime());
    }),
  ).pipe(
    withArgvTracking(config),
    withCommandCapabilities(readOnlyCapabilities()),
    Command.withDescription(
      "Check compatibility, ownership, lint, and workspace sync (convergence) without downloading or changing files",
    ),
    Command.withExamples([
      {
        command: `axm ${[...route, "check", type === "mcp-server" ? "context" : "review"].join(" ")} --json`,
        description:
          type === "mcp-server"
            ? "Check an MCP connection and its contributors"
            : "Check a local extension and its contributors",
      },
      {
        command: `axm ${[...route, "check"].join(" ")} --all --checks lint --strict`,
        description: "Run local lint checks and fail on warnings",
      },
      {
        command: `axm ${[...route, "check"].join(" ")} --path ${type === "mcp-server" ? ".mcp.json" : "AGENTS.md"} --json`,
        description: "Check what AXM manages at this path",
      },
    ]),
  );
};
export const checkCommand = makeLocalCheckCommand();
