/**
 * Running a real lint over a throwaway workspace from this package's own
 * tests and specifications.
 *
 * The fixture in `./testing.js` supplies the workspace and every service a
 * lint run reads it through except the two the package deliberately leaves to
 * its caller: the platform, and the statement of which extension types
 * contribute projections. This helper states both — the host file system, so
 * a run observes the same bytes the product observes;
 * and no projection participants, so nothing outside `@agentxm/workspace-features/linting`
 * decides what a fixture's workspace is expected to contain.
 */

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";

import { RegistryClientFactory } from "@agentxm/registry-client";

import { NoProjectionParticipants } from "@agentxm/workspace-kernel/projection/testing";

import type { LintWorkspaceFixture } from "./testing.js";
import { fixLintWorkspace, queryLintWorkspace } from "./run/lint-workspace.js";
import type { LintJsonFinding } from "./json-schema.js";

/** Keep Registry assessment offline for fixtures that exercise local lint facts. */
export const OfflineHttpClient: Layer.Layer<HttpClient.HttpClient> = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          request,
          cause: new Error("Registry assessment is unavailable in this lint fixture."),
          description: "Offline test transport",
        }),
      }),
    ),
  ),
);

// The workspace fixture composes source services, but local lint must never use them.
const UnusedRegistryClients = Layer.succeed(RegistryClientFactory, {
  authorityContext: () => Effect.die("Unexpected Registry authority lookup"),
  withReadPhase: (effect) => effect,
  invalidateReadPhase: Effect.void,
  observeReadySelections: () => Effect.void,
  resumeReadPhase: Effect.void,
  forEndpoint: () => Effect.die("Local lint requested Registry content"),
  lifecycle: () => Effect.die("Local lint requested Registry lifecycle"),
  wire: () => Effect.die("Local lint requested Registry transport"),
});

/** Every service a lint run over `fixture` reads the workspace through. */
export const lintServices = (fixture: LintWorkspaceFixture, fileSystem?: FileSystem.FileSystem) =>
  fixture.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        fileSystem === undefined
          ? NativePlatformTest
          : Layer.merge(NativePlatformTest, Layer.succeed(FileSystem.FileSystem, fileSystem)),
        NoProjectionParticipants,
        UnusedRegistryClients,
      ),
    ),
  );

/** The workspace-view selection every project-scope example lints through. */
export const projectSelection = (fixture: LintWorkspaceFixture, fix = false) => ({
  workspaceRoot: fixture.root,
  userHome: fixture.root,
  scope: "project" as const,
  input: { view: "filesystem" as const },
  nativeView: { kind: "workspace" as const },
  fix,
});

/** Report the workspace's facts, without changing it. */
export const lintProject = (
  fixture: LintWorkspaceFixture,
  options: { readonly strict?: boolean } = {},
) => queryLintWorkspace(projectSelection(fixture), { strict: options.strict ?? false });

/** Report the facts of a project whose user scope lives at a separate `userHome`. */
export const lintProjectWithHome = (
  fixture: LintWorkspaceFixture,
  userHome: string,
  options: { readonly strict?: boolean } = {},
) =>
  queryLintWorkspace(
    { ...projectSelection(fixture), userHome },
    { strict: options.strict ?? false },
  );

/** Repair the determined state, then report what remains. */
export const fixProject = (
  fixture: LintWorkspaceFixture,
  options: { readonly strict?: boolean } = {},
) => fixLintWorkspace(projectSelection(fixture, true), { strict: options.strict ?? false });

/** A finding reduced to the pair a decision table names it by. */
export const ruleSeverityRows = (
  findings: ReadonlyArray<LintJsonFinding>,
): ReadonlyArray<readonly [string, string]> =>
  findings.map(({ ruleId, severity }) => [ruleId, severity] as const);
