import * as Effect from "effect/Effect";
import { Param, Argument, CliError, Command, Flag } from "effect/cli";
import {
  installableExtensionTypes,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";
import {
  LocalInspection,
  LocalInspectionDocumentSchema,
  inspectionSelectionIssue,
  type LocalInspectionDocument,
  type LocalInspectionRequest,
  type InspectionSelection,
} from "@agentxm/workspace-features/inspection";
import { makeAppError, type AppError } from "../../app-error/index.js";
import { agentFlag } from "../../cli-flags/agent-flag.js";
import { scopeFlag } from "../../cli-flags/scope-flag.js";

import { Verbosity } from "../../cli-flags/index.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { inspectionFailureToAppError } from "../../feature-errors.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { emitResult } from "../../screen/index.js";
import { suggestionsForCurrentWorkspace } from "../shared/scoped-command.js";
import { localInspectionDoc } from "./view.js";
import { withRuntime, withWorkspace } from "../../runtime.js";
import { extensionTypePresentation } from "../extension-type-presentation.js";
import { readOnlyCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";

const inspectionExitCode = (document: LocalInspectionDocument): number => {
  const failures = document.requests.filter((request) => request.code !== 0);
  return failures.length === 0
    ? 0
    : document.requests.length === 1 && document.requests[0]?.kind !== "all"
      ? (failures[0]?.code ?? 1)
      : 1;
};
/** Build the same scope-aware list command for unresolved show and check requests. */
export const inspectionNavigation = Effect.fnUntraced(function* (
  requests: LocalInspectionDocument["requests"],
  types: LocalInspectionRequest["types"],
) {
  if (requests.every((row) => row.resolution === "resolved")) return { requests, suggestions: [] };
  const type = types?.length === 1 ? types[0] : undefined;
  const suggestions = yield* suggestionsForCurrentWorkspace([
    {
      description: type === "mcp-server" ? "List MCP connections" : "List local inventory",
      invocation: {
        command: type === undefined ? ["list"] : [extensionTypePresentation(type).route, "list"],
        arguments: [],
      },
    },
  ]);
  const navigation = suggestions.flatMap(({ cmd }) => (cmd === undefined ? [] : [cmd]));
  return {
    suggestions,
    requests: requests.map((row) => (row.resolution === "resolved" ? row : { ...row, navigation })),
  };
});

export const handleLocalInspection = Effect.fn("Show.handle")(function* (
  request: LocalInspectionRequest,
) {
  const result = yield* withLiveOperation(
    { name: "Inspect local subjects", mode: "query" },
    LocalInspection.query(request).pipe(
      Effect.catchTag("InvalidInspectionSelection", (failure) =>
        Effect.fail(makeAppError({ code: "usage", detail: failure.detail })),
      ),
      Effect.mapError(inspectionFailureToAppError),
    ),
    (document) => ({ outcome: "completed", exitCode: inspectionExitCode(document) }),
  );
  const detailed = (yield* Verbosity).isAtLeast("verbose");
  const { requests } = yield* inspectionNavigation(result.requests, request.types);
  const document = { ...result, requests };
  return yield* emitResult(document, LocalInspectionDocumentSchema, () =>
    localInspectionDoc(document, detailed),
  );
});

export const localShowConfig = {
  name: Argument.String("name").pipe(
    Param.withDescription(
      "Exact local name or full extension name. Repeat to list several in order",
    ),
    Argument.atLeast(0),
  ),
  path: Flag.String("path").pipe(
    Param.withDescription("Inspect this exact local path; repeat to inspect several paths"),
    Flag.atLeast(0),
  ),
  all: Flag.Boolean("all").pipe(
    Param.withDescription("Inspect the complete local inventory"),
    Param.withDefault(false),
  ),
  scope: scopeFlag,
  agent: agentFlag.pipe(
    Param.withDescription(
      "Filter agent output details while keeping ownership and dependency information",
    ),
  ),
};
export const selectLocalInspection = (
  args: {
    readonly name: ReadonlyArray<string>;
    readonly path: ReadonlyArray<string>;
    readonly all: boolean;
  },
  route: ReadonlyArray<string>,
  operation: "show" | "check" = "show",
): Effect.Effect<InspectionSelection, AppError | CliError.ShowHelp> => {
  const modes = Number(args.name.length > 0) + Number(args.path.length > 0) + Number(args.all);
  if (modes === 0)
    return Effect.fail(
      new CliError.ShowHelp({ commandPath: ["axm", ...route, operation], errors: [] }),
    );
  if (modes !== 1)
    return Effect.fail(
      makeAppError({
        code: "usage",
        detail: "Choose exactly one selection mode: identities, --path, or --all",
      }),
    );
  const selection: InspectionSelection = args.all
    ? { kind: "all" }
    : args.path.length > 0
      ? { kind: "paths", paths: args.path }
      : { kind: "identities", identities: args.name };
  const issue = inspectionSelectionIssue(selection);
  return issue === undefined
    ? Effect.succeed(selection)
    : Effect.fail(makeAppError({ code: "usage", detail: issue }));
};

export const makeLocalShowCommand = (type?: InstallableExtensionType) => {
  const route = type === undefined ? [] : [extensionTypePresentation(type).route];
  const config = {
    ...localShowConfig,
    ...(type === undefined
      ? {
          type: Flag.Literals("type", [...installableExtensionTypes]).pipe(
            Param.withDescription("Restrict local candidates to this extension type"),
            Flag.atLeast(0),
          ),
        }
      : {}),
  };
  return Command.make("show", config, (args) =>
    selectLocalInspection(args, route).pipe(
      Effect.flatMap((selection) =>
        handleLocalInspection({
          selection,
          types: type === undefined ? (args.type ?? []) : [type],
          agents: args.agent,
        }).pipe(withWorkspace({ scope: args.scope, allowUninitialized: true }), withRuntime()),
      ),
    ),
  ).pipe(
    withArgvTracking(config),
    withCommandCapabilities(readOnlyCapabilities()),
    Command.withDescription(
      type === "mcp-server"
        ? "Inspect MCP connections, their sources and agent configuration"
        : type === undefined
          ? "Inspect local extensions and MCP connections, including where to edit them"
          : "See where extensions are installed, where to edit them, and what requires them",
    ),
    Command.withExamples([
      {
        command: `axm ${[...route, "show", type === "mcp-server" ? "context" : "review"].join(" ")} --json`,
        description:
          type === "mcp-server" ? "Inspect one MCP connection" : "Inspect one local extension",
      },
      {
        command: `axm ${[...route, "show"].join(" ")} --all --json`,
        description: "Inspect the complete local inventory",
      },
      {
        command: `axm ${[...route, "show"].join(" ")} --path ${type === "mcp-server" ? ".mcp.json" : "AGENTS.md"} --json`,
        description: "Show what AXM manages at this path",
      },
    ]),
  );
};
export const showCommand = makeLocalShowCommand();
