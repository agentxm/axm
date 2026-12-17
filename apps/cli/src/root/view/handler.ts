import { isHttpRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { InvocationProjectSettings } from "../../runtime.js";
import { DEFAULT_WORKSPACE_SCOPE } from "@agentxm/extension-model/unstable/workspace-scope";

import { observeUnit } from "@agentxm/workspace-kernel/operations";
import {
  resolveViewHandle,
  resolveViewRegistry,
  ViewDocumentSchema,
  ViewExtension,
  ViewFieldValueSchema,
  type ViewDocument,
  type ViewExtensionResult,
  type ViewFieldValue,
  type ViewTargetRegistry,
  type PublishedMetadataUnavailable,
} from "@agentxm/workspace-features/inspection";
import type { ExtensionFqnParts } from "@agentxm/extension-model/unstable/extensions";
import type { IdentifierResourceType } from "@agentxm/workspace-kernel/sources";

import { observedRegistryCredential } from "@agentxm/registry-access/authentication";

import { emitResult } from "../../screen/index.js";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { publishedMetadataUnavailableToAppError } from "../inspection-errors.js";
import { viewPageDoc } from "./view.js";

export interface ViewHandlerArgs {
  readonly handle: string;
  readonly field: Option.Option<string>;
  readonly registry: Option.Option<string>;
  readonly type?: Option.Option<IdentifierResourceType>;
}

const emitFieldValue = (value: ViewFieldValue) =>
  Effect.gen(function* () {
    yield* emitResult(value, ViewFieldValueSchema, () =>
      typeof value === "string"
        ? `${value}\n`
        : Array.isArray(value)
          ? `${value.join("\n")}\n`
          : value === null
            ? "active\n"
            : `${JSON.stringify(value, null, 2)}\n`,
    );
  });

const emitDocument = (data: ViewDocument) =>
  Effect.gen(function* () {
    yield* emitResult(data, ViewDocumentSchema, () => viewPageDoc(data));
  });

const emit = (result: ViewExtensionResult) =>
  result.outcome === "field" ? emitFieldValue(result.value) : emitDocument(result.document);

const readAndEmit = (args: {
  readonly handle: string;
  readonly field: Option.Option<string>;
  readonly targetRegistry: ViewTargetRegistry;
  readonly parts: ExtensionFqnParts;
}) =>
  Effect.gen(function* () {
    const { endpoint } = args.targetRegistry;
    const hookContext =
      args.parts.type === "hook" && Option.isNone(args.field)
        ? {
            scope: DEFAULT_WORKSPACE_SCOPE,
            agents: yield* (yield* InvocationProjectSettings).configuredAgents,
          }
        : undefined;
    const result = yield* withLiveOperation(
      { name: `View ${args.handle}`, mode: "query" },
      observeUnit(
        { id: "index", label: `${args.handle} from ${args.targetRegistry.registryName}` },
        Effect.catchTags(
          ViewExtension.read({ ...args, ...(hookContext === undefined ? {} : { hookContext }) }),
          {
            PublishedMetadataUnavailable: (failure: PublishedMetadataUnavailable) =>
              Effect.flatMap(
                failure.reason === "not-found" && isHttpRegistryEndpoint(endpoint)
                  ? observedRegistryCredential(endpoint).pipe(
                      Effect.map((observed) => (observed === "absent" ? endpoint : undefined)),
                    )
                  : Effect.succeed(undefined),
                (signedOutRegistry) =>
                  Effect.fail(publishedMetadataUnavailableToAppError(failure, signedOutRegistry)),
              ),
          },
        ),
      ),
    );
    yield* emit(result);
  });

/**
 * Naming the target and the handle happens before any read, so none of these
 * is a miss and none of them is answered by signing in.
 */
const unresolvable = {
  PublishedMetadataUnavailable: (failure: PublishedMetadataUnavailable) =>
    Effect.fail(publishedMetadataUnavailableToAppError(failure)),
} as const;

export const handleView = Effect.fn("View.handle")(function* (args: ViewHandlerArgs) {
  const selection = yield* workspaceQuery(
    Effect.gen(function* () {
      const parts = yield* Effect.catchTags(
        resolveViewHandle({ handle: args.handle, type: args.type ?? Option.none() }),
        unresolvable,
      );
      return { parts, targetRegistry: yield* resolveViewRegistry(args.registry) };
    }),
  );
  yield* readAndEmit({ handle: args.handle, field: args.field, ...selection });
});

/** A fully qualified identity needs only the invocation's settings and Registry. */
export const handleQualifiedView = Effect.fn("View.handleQualified")(function* (
  args: Pick<ViewHandlerArgs, "handle" | "field" | "registry"> & {
    readonly parts: ExtensionFqnParts;
  },
) {
  const targetRegistry = yield* resolveViewRegistry(args.registry);
  yield* readAndEmit({ ...args, targetRegistry });
});
