/**
 * Driving the publish use case from this package's own tests and
 * specifications.
 *
 * A publish is the one operation whose effect leaves the workspace, so the
 * world it runs in is real: a throwaway project with authored extensions on
 * disk, the production workspace-state services over it, and a `file://`
 * Registry whose every upload lands as an observable file. The transport is
 * offline unless an example supplies one, so a publish that passes here is
 * simultaneously evidence that the exercised path never opened a socket.
 *
 * Every helper resolves a request through the same two calls the application
 * makes — `PublishExtensions.prepare` then `previewOrApply` — so an example
 * observes the use case rather than a rehearsal of it.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { snapshotPath, snapshotTree } from "@agentxm/workspace-kernel/workspace-state/testing";
import * as os from "node:os";
import * as nodePath from "node:path";
import { inflateRawSync } from "node:zlib";

import { expect } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import {
  WorkspaceFileWriteLocksLive,
  WorkspaceTransactionScopesLive,
} from "@agentxm/workspace-kernel/settlement/live";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Predicate from "effect/Predicate";

import type { GitDirectoryComparisonService } from "@agentxm/workspace-kernel/sources";
import { GitDirectoryComparisonTest } from "@agentxm/workspace-kernel/sources/testing";
import {
  AuthClientTest,
  AuthLoginPresenterTest,
  CredentialStoreTest,
  type CredentialFile,
  DeviceLoginInteractionTest,
  TokenExchangeTest,
  WorkloadCredentialsTest,
} from "@agentxm/registry-access/testing";
import {
  RegistryRequestAuthorizationLive,
  SessionRefresherLive,
} from "@agentxm/registry-access/adapters";
import { RegistryClientFactoryLive, RegistryHttpClient } from "@agentxm/registry-client";
import {
  RegistryClientFactoryTest,
  RegistryContextTest,
  testRegistryUrl,
} from "@agentxm/registry-client/testing";
import { validateArchive } from "@agentxm/extension-content";
import type { LintRuleSeverity } from "@agentxm/extension-content/lint";
import { ResolutionMetadataRequestSchema } from "@agentxm/registry-protocol/unstable/registry/resolution-metadata";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { formatFqn } from "@agentxm/extension-model/unstable/extensions";
import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  PUBLICATION_SET_CONTRACT,
  PreviewPublicationSetRequestSchema,
  publicationDescriptorDigest,
  publicationSetDigest,
  type PreviewPublicationSetRequest,
} from "@agentxm/registry-protocol/unstable/registry/publication-set";
import {
  applyPlanExecution,
  previewPlanExecution,
  type PlanExecution,
  type PlanPolicyId,
  type OperationRefused,
} from "@agentxm/workspace-kernel/operations";
import {
  PlanInvocationTest,
  ResolvePlanInteractionTest,
} from "@agentxm/workspace-kernel/planning/testing";
import { layer as WorkspaceStateLayer } from "@agentxm/workspace-kernel/workspace-state/live";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";

import { isPublishRefusal } from "./errors.js";
import { normalizePublishResult, type PublishResult } from "./publish/result.js";
import type { PublishRequest } from "./publish/model.js";
import { PublishExtensions, type PublishOutcome } from "./publish/use-case.js";
import { ProjectRegistryContextTest } from "../testing/workspace-world.js";
import {
  makePublishTarget,
  publishRequest,
  writeAuthoredExtension,
  type AuthoredExtensionFixture,
} from "./testing.js";

/** Plan and admit a publication archive as publish prepares one, without publishing it. */
export { prepareZipArchive } from "./archive.js";

/** A selection read against a Registry with no previously published identities. */
export const unpublishedSelectionResponse = (
  request: HttpClientRequest.HttpClientRequest,
): Response => {
  if (request.body._tag !== "Uint8Array") throw new Error("Expected encoded selection request");
  const input = Schema.decodeUnknownSync(Schema.fromJsonString(ResolutionMetadataRequestSchema))(
    new TextDecoder().decode(request.body.body),
  );
  return Response.json({
    schemaVersion: 2,
    purpose: "select",
    selectionPolicyVersion: "1",
    observedAt: "2026-11-13T12:00:00Z",
    results: input.items.map(({ key }) => ({ key, outcome: "unavailable" })),
  });
};

/** One mutating call the recording file system observed. */
export interface FileSystemWriteEvent {
  readonly operation:
    | "chmod"
    | "chown"
    | "copy"
    | "copyFile"
    | "link"
    | "makeDirectory"
    | "open"
    | "remove"
    | "rename"
    | "symlink"
    | "truncate"
    | "utimes"
    | "writeFile";
  /** Every path the call could change. */
  readonly paths: ReadonlyArray<string>;
}

/**
 * A file system that delegates every call and reports each mutating one, so
 * a preview shown to leave protected state unchanged is also shown never to
 * have attempted a write beneath it. A fixture can also observe file payload reads.
 */
const recordingFileSystemLayer = (
  onWrite: (event: FileSystemWriteEvent) => void,
  onFileRead?: (path: string, bytes: Uint8Array) => void,
  onDirectoryRead?: (path: string, names: ReadonlyArray<string>) => void,
): Layer.Layer<FileSystem.FileSystem, never, FileSystem.FileSystem> =>
  Layer.effect(
    FileSystem.FileSystem,
    Effect.map(FileSystem.FileSystem, (fileSystem) => {
      const record = (operation: FileSystemWriteEvent["operation"], paths: ReadonlyArray<string>) =>
        Effect.sync(() => onWrite({ operation, paths }));
      const opensForWriting = (flag: string | undefined): boolean =>
        flag !== undefined && /[wa+]/u.test(flag);
      return FileSystem.make({
        ...fileSystem,
        ...(onDirectoryRead === undefined
          ? {}
          : {
              readDirectory: (
                directory: string,
                options?: Parameters<FileSystem.FileSystem["readDirectory"]>[1],
              ) =>
                fileSystem
                  .readDirectory(directory, options)
                  .pipe(
                    Effect.tap((names) => Effect.sync(() => onDirectoryRead(directory, names))),
                  ),
            }),
        ...(onFileRead === undefined
          ? {}
          : {
              readFile: (path: string) =>
                fileSystem
                  .readFile(path)
                  .pipe(Effect.tap((bytes) => Effect.sync(() => onFileRead(path, bytes)))),
            }),
        chmod: (path, mode) =>
          record("chmod", [path]).pipe(Effect.andThen(fileSystem.chmod(path, mode))),
        chown: (path, uid, gid) =>
          record("chown", [path]).pipe(Effect.andThen(fileSystem.chown(path, uid, gid))),
        copy: (fromPath, toPath, options) =>
          record("copy", [toPath]).pipe(Effect.andThen(fileSystem.copy(fromPath, toPath, options))),
        copyFile: (fromPath, toPath) =>
          record("copyFile", [toPath]).pipe(Effect.andThen(fileSystem.copyFile(fromPath, toPath))),
        link: (fromPath, toPath) =>
          record("link", [toPath]).pipe(Effect.andThen(fileSystem.link(fromPath, toPath))),
        makeDirectory: (path, options) =>
          record("makeDirectory", [path]).pipe(
            Effect.andThen(fileSystem.makeDirectory(path, options)),
          ),
        open: (path, options) =>
          (opensForWriting(options?.flag) ? record("open", [path]) : Effect.void).pipe(
            Effect.andThen(fileSystem.open(path, options)),
          ),
        remove: (path, options) =>
          record("remove", [path]).pipe(Effect.andThen(fileSystem.remove(path, options))),
        rename: (oldPath, newPath) =>
          record("rename", [oldPath, newPath]).pipe(
            Effect.andThen(fileSystem.rename(oldPath, newPath)),
          ),
        symlink: (fromPath, toPath) =>
          record("symlink", [toPath]).pipe(Effect.andThen(fileSystem.symlink(fromPath, toPath))),
        truncate: (path, length) =>
          record("truncate", [path]).pipe(Effect.andThen(fileSystem.truncate(path, length))),
        utimes: (path, atime, mtime) =>
          record("utimes", [path]).pipe(Effect.andThen(fileSystem.utimes(path, atime, mtime))),
        writeFile: (path, data, options) =>
          record("writeFile", [path]).pipe(
            Effect.andThen(fileSystem.writeFile(path, data, options)),
          ),
      });
    }),
  );

const isWithin = (root: string, candidate: string): boolean => {
  const relative = nodePath.relative(root, candidate);
  return relative === "" || (!relative.startsWith("..") && !nodePath.isAbsolute(relative));
};

export interface PublishWorldOptions {
  readonly onFileRead?: (path: string, bytes: Uint8Array) => void;
  readonly onDirectoryRead?: (path: string, names: ReadonlyArray<string>) => void;
  /** Settings document for the project, written as authored. */
  readonly settings?: Readonly<Record<string, unknown>>;
  /** Git worktree comparison; the default reports no enclosing worktree. */
  readonly compare?: GitDirectoryComparisonService["compare"];
  /** Registry answers for the auth client; defaults to the client's own. */
  readonly auth?: Parameters<typeof AuthClientTest>[0];
  /** Device-login interaction; the default never opens a browser. */
  readonly deviceLogin?: Parameters<typeof DeviceLoginInteractionTest>[0];
  /**
   * The transport the publish reaches the Registry through. Omitted, every
   * request dies, which is what a `file://` target example wants.
   */
  readonly httpClient?: HttpClient.HttpClient;
  /** Where the built-in default Registry is served, when settings name no other default. */
  readonly registryUrl?: string;
  /** The signed-in session a remote publish carries; omitted, the world is signed out. */
  readonly credentials?: CredentialFile;
}

/**
 * A throwaway project workspace with the production workspace services over
 * it and a `file://` Registry to publish into.
 */
export const makePublishWorld = (options: PublishWorldOptions = {}) => {
  const root = fs.realpathSync(fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-publish-")));
  fs.mkdirSync(nodePath.join(root, ".axm"), { recursive: true });
  const target = makePublishTarget(root);
  const registry = "publication";
  const writeSettings = (settings: Readonly<Record<string, unknown>>): void => {
    // Local destinations are configured sources, selected by name like production.
    const sources = Array.isArray(settings["sources"]) ? settings["sources"] : [];
    fs.writeFileSync(
      nodePath.join(root, "axm.json"),
      JSON.stringify(
        {
          ...settings,
          sources: [
            ...sources.filter(
              (source: unknown) =>
                typeof source !== "object" ||
                source === null ||
                !("name" in source) ||
                source.name !== registry,
            ),
            { name: registry, type: "registry", location: target.url },
          ],
        },
        null,
        2,
      ),
    );
  };
  const readSettings = (): Readonly<Record<string, unknown>> => {
    const parsed: unknown = JSON.parse(fs.readFileSync(nodePath.join(root, "axm.json"), "utf8"));
    if (!Predicate.isObject(parsed)) {
      throw new Error("Expected axm.json to contain an object");
    }
    return Object.fromEntries(Object.entries(parsed));
  };
  writeSettings({ owner: "@acme", agents: [], ...options.settings });
  fs.writeFileSync(nodePath.join(root, "axm.lock"), "version = 1\n");

  const writes: Array<FileSystemWriteEvent> = [];
  const transport =
    options.httpClient === undefined
      ? HttpClient.make(() => Effect.die(new Error("No HTTP request in this publish fixture")))
      : options.httpClient;

  const platform = Layer.provideMerge(
    Layer.mergeAll(
      WorkspaceTransactionScopesLive,
      recordingFileSystemLayer(
        (event) => void writes.push(event),
        options.onFileRead,
        options.onDirectoryRead,
      ),
      WorkspaceFileWriteLocksLive,
    ),
    NativePlatformTest,
  );
  const interaction = ResolvePlanInteractionTest();
  const base = Layer.provideMerge(
    Layer.mergeAll(
      AuthClientTest(options.auth),
      AuthLoginPresenterTest().layer,
      DeviceLoginInteractionTest(
        options.deviceLogin ?? {
          openBrowser: () => Effect.die(new Error("This publish fixture opens no browser")),
        },
      ).layer,
      // A world without seeded credentials is signed out, which is what a
      // `file://` target example wants and what a remote example refuses.
      CredentialStoreTest({ initialData: options.credentials }),
      // No example runs in a GitHub Actions job, so no identity is exchanged.
      WorkloadCredentialsTest(),
      GitDirectoryComparisonTest(options.compare),
      Layer.succeed(HttpClient.HttpClient, transport),
      Layer.succeed(RegistryHttpClient, transport),
      PlanInvocationTest,
      interaction.layer,
    ),
    platform,
  );
  // The Registry a publish addresses is selected from the workspace settings,
  // as the executable selects it.
  const selected = Layer.provideMerge(
    ProjectRegistryContextTest({
      projectRoot: root,
      builtInUrl: options.registryUrl ?? testRegistryUrl,
    }),
    base,
  );
  // The production request authorization wraps the transport, so a seeded
  // session authenticates every Registry request exactly as it does in the
  // CLI. No example here exercises renewal, so the token endpoint stays
  // unimplemented: a seeded session is valid and never reaches it.
  const withRefresher = Layer.provideMerge(
    Layer.provide(SessionRefresherLive, Layer.merge(TokenExchangeTest(), selected)),
    selected,
  );
  const authenticated = Layer.provideMerge(
    Layer.provide(RegistryRequestAuthorizationLive, withRefresher),
    withRefresher,
  );
  // Registry clients are built over the authenticated transport, as the
  // executable builds them, so an upload carries the seeded session.
  const services = Layer.provideMerge(
    WorkspaceStateLayer({ scope: "project", projectRoot: decodeAbsolutePathSync(root) }),
    Layer.provideMerge(RegistryClientFactoryLive, authenticated),
  );

  return {
    /** Absolute project root of the temporary workspace. */
    root,
    /** The `file://` Registry a publish uploads into. */
    target,
    registry,
    readSettings,
    writeSettings,
    /**
     * Adds a workspace lint severity override to `axm.json`: the configurable
     * local policy `axm lint` honors and the fixed publication gate ignores.
     */
    setLintRule: (ruleId: string, severity: LintRuleSeverity): void => {
      writeSettings({ ...readSettings(), lint: { rules: { [ruleId]: severity } } });
    },
    /** Writes one workspace-authored extension as its `new` command leaves it. */
    write: (
      type: Parameters<typeof writeAuthoredExtension>[1],
      fixture: AuthoredExtensionFixture,
    ) => writeAuthoredExtension(root, type, fixture),
    /** Every mutating file-system call the run made. */
    writes,
    /** What the plan interaction port was asked to present and confirm. */
    interactionState: () => interaction.state,
    /** Exact content of every declared protected path, missing ones as empty. */
    snapshotProtectedState: (
      protectedPaths: ReadonlyArray<string>,
    ): Readonly<Record<string, Readonly<Record<string, string>>>> =>
      Object.fromEntries(
        protectedPaths.map((relative) => [relative, snapshotPath(nodePath.join(root, relative))]),
      ),
    /** Every recorded write whose target lies beneath a protected path. */
    protectedWrites: (protectedPaths: ReadonlyArray<string>): ReadonlyArray<FileSystemWriteEvent> =>
      writes.filter((event) =>
        event.paths.some((path) =>
          protectedPaths.some((relative) =>
            isWithin(nodePath.join(root, relative), nodePath.resolve(path)),
          ),
        ),
      ),
    /** Exact content of the whole Registry, for a "nothing changed" comparison. */
    snapshotRegistry: (): Readonly<Record<string, string>> => snapshotTree(target.root),
    /** The bytes the Registry actually holds for one published version. */
    archive: (name: string, version = "1.0.0", plural = "skills"): Uint8Array =>
      fs.readFileSync(
        nodePath.join(target.root, "extensions", "@acme", plural, name, `${version}.zip`),
      ),
    provide: <A, E, R>(effect: Effect.Effect<A, E, R>) => effect.pipe(Effect.provide(services)),
    cleanup: (): void => {
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
};

export type PublishWorld = ReturnType<typeof makePublishWorld>;

/** The request every publish route builds, with this world's Registry as target. */
export const requestFor = (
  world: Pick<PublishWorld, "registry">,
  overrides: Partial<PublishRequest> = {},
): PublishRequest => publishRequest(world.registry, overrides);

/**
 * The execution one request asks for: a preview, or an apply whose
 * preapprovable confirmations are already approved and whose accepted
 * policies carry the source-state acceptance the request expressed.
 */
const executionFor = (request: PublishRequest): PlanExecution =>
  request.preview
    ? previewPlanExecution
    : applyPlanExecution({
        approval: "preapproved",
        acceptedPolicies: new Set<PlanPolicyId>(request.acceptWarnings ? ["accept-warnings"] : []),
        recovery: { command: [], arguments: [] },
      });

/**
 * Resolve one publish request the way the application does: prepare, then
 * preview or apply. Selection stays interruptible while the resolution settles
 * an interruption into an outcome behind its own control, so an interrupted
 * run still records what it resolved — pass `record` to read that outcome,
 * because the fiber itself still terminates as interrupted.
 */
export const runPublish = (request: PublishRequest, record?: Array<PublishOutcome>) =>
  Effect.uninterruptibleMask((restore) =>
    Effect.gen(function* () {
      const preparation = yield* restore(PublishExtensions.prepare(request));
      const outcome =
        preparation._tag === "Settled"
          ? preparation.outcome
          : yield* PublishExtensions.previewOrApply(preparation.candidate, executionFor(request));
      record?.push(outcome);
      return outcome;
    }),
  );

/** The `publish-result-v3` document one outcome reports. */
export const publishDocument = (outcome: PublishOutcome): PublishResult =>
  normalizePublishResult({
    mode: outcome.mode,
    ...(outcome.preconditions === undefined ? {} : { preconditions: outcome.preconditions }),
    ...(outcome.riskConditions === undefined ? {} : { riskConditions: outcome.riskConditions }),
    selection: outcome.selection,
    publicationSet: outcome.publicationSet,
    results: outcome.results,
    ...(outcome.failure === undefined ? {} : { failure: outcome.failure }),
    ...(outcome.interruption === undefined ? {} : { interruption: outcome.interruption }),
  });

/**
 * The typed failure a run that could not complete terminated with. Reading it
 * through this helper keeps an example from silently passing on a run that
 * unexpectedly succeeded.
 */
export const publishFailureOf = (outcome: PublishOutcome): OperationRefused => {
  expect(outcome.disposition._tag).toBe("Failed");
  if (outcome.disposition._tag !== "Failed") {
    throw new Error(`Expected a failed publish, not ${outcome.disposition._tag}`);
  }
  return outcome.disposition.failure;
};

/** The feature's policy refusal, when a run refused before it settled anything. */
export const expectPublishRefused = (failure: unknown): OperationRefused => {
  expect(isPublishRefusal(failure)).toBe(true);
  if (!isPublishRefusal(failure)) {
    throw new Error(`Expected a publish policy refusal, not ${String(failure)}`);
  }
  return failure;
};

/** A JSON Registry response, as the Registry sends one. */
export const jsonRegistryResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** A problem-details Registry rejection with the given code and status. */
export const registryProblem = (code: string, status: number): Response =>
  jsonRegistryResponse(
    {
      type: status === 500 ? "about:blank" : `https://registry.agentxm.ai/v1/problems/${code}`,
      status,
      detail: "Synthetic Registry rejection",
      code,
    },
    status,
  );

/** Inspect the real ZIP's central directory and independently decompress each entry. */
export const archiveContents = (bytes: Uint8Array) =>
  Effect.gen(function* () {
    const { entries } = yield* validateArchive(bytes);
    return Object.fromEntries(
      entries.map((entry) => {
        const start = entry.localDataOffset;
        const compressed = bytes.subarray(start, start + entry.compressedSize);
        const content =
          entry.compressionMethod === 0 ? Buffer.from(compressed) : inflateRawSync(compressed);
        return [entry.fileName, content] as const;
      }),
    );
  });

/** The remote Registry an authenticated publish and its uploads address. */
export const remotePublicationRegistry = "https://registry.example.test";
/** The condition the authoritative publication preview binds every upload to. */
export const publicationCondition = '"pv2-reviewed"';
/** The session token the signed-in remote fixture publishes with. */
export const publicationSessionToken = "SYNTHETIC_PUBLICATION_SESSION";

/** The visibility a previewed publication resolves to in the remote fixture. */
const reviewedVisibility = {
  value: "private",
  disposition: "establish",
  source: "explicit",
} as const;

export interface RemotePublishWorldOptions {
  /** Hold authoritative preview delivery while a scenario changes local source. */
  readonly beforePreviewResponse?: Effect.Effect<void>;
  readonly settings?: Readonly<Record<string, unknown>>;
  readonly compare?: GitDirectoryComparisonService["compare"];
  /** Answer one archive upload; the default acknowledges the previewed bytes. */
  readonly upload?: (
    request: HttpClientRequest.HttpClientRequest,
    index: number,
    success: (request: HttpClientRequest.HttpClientRequest) => Response,
  ) => Effect.Effect<Response>;
  /** Answer an owner lookup; the default reports every owner as existing. */
  readonly ownerResponse?: (owner: string) => Response;
  /** Publish signed out; the default seeds a session for the remote Registry. */
  readonly signedOut?: boolean;
  /** Versions the Registry already has, by fully qualified name; the default has none. */
  readonly published?: Readonly<Record<string, string>>;
  /** Answer the authoritative preview; the default admits every descriptor sent. */
  readonly preview?: (request: HttpClientRequest.HttpClientRequest) => Effect.Effect<Response>;
}

/** A selection read against a Registry that has exactly the given versions. */
const publishedSelectionResponse = (
  request: HttpClientRequest.HttpClientRequest,
  published: Readonly<Record<string, string>>,
): Response => {
  if (request.body._tag !== "Uint8Array") throw new Error("Expected encoded selection request");
  const input = Schema.decodeUnknownSync(Schema.fromJsonString(ResolutionMetadataRequestSchema))(
    new TextDecoder().decode(request.body.body),
  );
  return Response.json({
    schemaVersion: 2,
    purpose: "select",
    selectionPolicyVersion: "1",
    observedAt: "2026-11-13T12:00:00Z",
    results: input.items.map(({ key, identity }) => {
      const version = published[formatFqn(identity)];
      return version === undefined
        ? { key, outcome: "unavailable" }
        : {
            key,
            outcome: "metadata",
            page: {
              publisherBindingId: "hbnd_example",
              visibility: "private",
              archival: null,
              deprecation: null,
              revision: "revision-one",
              observedAt: "2026-11-13T12:00:00Z",
              validUntil: "2026-11-13T12:01:00Z",
              versions: [
                {
                  version,
                  published: "2026-11-01T12:00:00Z",
                  integrity: "sha512-published",
                },
              ],
              continuation: null,
            },
          };
    }),
  });
};

/**
 * A publish world whose target is a remote Registry and whose person is signed
 * in: the publication set is previewed under their own session, and every
 * upload is observed as the actual HTTP request the Registry would receive.
 */
export const makeRemotePublishWorld = (options: RemotePublishWorldOptions = {}) => {
  const requests: Array<HttpClientRequest.HttpClientRequest> = [];
  const uploads: Array<HttpClientRequest.HttpClientRequest> = [];
  const previewRequests: Array<PreviewPublicationSetRequest> = [];
  let previewed: PreviewPublicationSetRequest | undefined;
  const previewedSet = (): PreviewPublicationSetRequest => {
    if (previewed === undefined) throw new Error("Expected an authoritative publication preview");
    return previewed;
  };
  const previewResponse = (body: unknown): Response => {
    if (!Schema.is(PreviewPublicationSetRequestSchema)(body)) {
      throw new Error("Expected a publication-set-v2 preview request");
    }
    previewed = body;
    const candidates = body.candidates;
    return jsonRegistryResponse(
      {
        contract: PUBLICATION_SET_CONTRACT,
        publicationSetDigest: publicationSetDigest(candidates),
        status: "admitted",
        candidates: candidates.map((candidate) => ({
          kind: "resolved",
          target: candidate.target,
          participation: candidate.participation,
          descriptorDigest: publicationDescriptorDigest(candidate),
          visibility: {
            target: formatFqn(candidate.target),
            intent: candidate.visibility.intent,
            request: candidate.visibility.request,
            resolved: reviewedVisibility,
            actual: null,
            comparison: "not-established",
            findings: [],
          },
          condition: publicationCondition,
        })),
        packs: candidates.flatMap((candidate) =>
          candidate.pack === undefined
            ? []
            : [
                {
                  target: candidate.target,
                  status: "admitted",
                  findings: [],
                  resolutions: candidate.pack.dependencies.map((dependency) => {
                    const selected = candidates.find(
                      (item) => formatFqn(item.target) === formatFqn(dependency),
                    );
                    if (selected === undefined) {
                      throw new Error(
                        "The remote publication fixture requires an authored selected dependency",
                      );
                    }
                    return { dependency, effectiveVersion: selected.target.version };
                  }),
                },
              ],
        ),
      },
      200,
    );
  };
  const success = (request: HttpClientRequest.HttpClientRequest): Response => {
    const url = Option.getOrThrow(HttpClientRequest.toUrl(request));
    const candidate = previewedSet().candidates.find((item) =>
      url.pathname.endsWith(`/${item.target.name}/${item.target.version}`),
    );
    if (candidate === undefined || request.body._tag !== "Uint8Array") {
      throw new Error("Expected an authorized archive upload");
    }
    return jsonRegistryResponse(
      {
        ...candidate.target,
        integrity: `sha512-${createHash("sha512").update(request.body.body).digest("base64")}`,
        sha256Hex: createHash("sha256").update(request.body.body).digest("hex"),
        publishedAt: "2026-08-11T00:00:00.000Z",
        visibility: reviewedVisibility,
        warnings: [],
        links: { html: `https://agentxm.ai/${formatFqn(candidate.target)}` },
      },
      201,
    );
  };
  const httpClient = HttpClient.make((request) =>
    Effect.gen(function* () {
      requests.push(request);
      if (request.method === "PUT") {
        uploads.push(request);
        return HttpClientResponse.fromWeb(
          request,
          options.upload === undefined
            ? success(request)
            : yield* options.upload(request, uploads.length - 1, success),
        );
      }
      const url = new URL(request.url);
      if (request.method === "POST" && url.pathname === "/v1/resolutions") {
        return HttpClientResponse.fromWeb(
          request,
          options.published === undefined
            ? unpublishedSelectionResponse(request)
            : publishedSelectionResponse(request, options.published),
        );
      }
      if (request.method === "POST" && url.pathname === "/v1/publish-previews") {
        if (request.body._tag !== "Uint8Array") {
          throw new Error("Expected an encoded preview request body");
        }
        const body: unknown = JSON.parse(new TextDecoder().decode(request.body.body));
        if (Schema.is(PreviewPublicationSetRequestSchema)(body)) previewRequests.push(body);
        if (options.preview !== undefined) {
          return HttpClientResponse.fromWeb(request, yield* options.preview(request));
        }
        const response = previewResponse(body);
        yield* options.beforePreviewResponse ?? Effect.void;
        return HttpClientResponse.fromWeb(request, response);
      }
      if (request.method === "GET" && url.pathname.startsWith("/v1/owners/")) {
        return HttpClientResponse.fromWeb(
          request,
          options.ownerResponse?.(decodeURIComponent(url.pathname.slice("/v1/owners/".length))) ??
            jsonRegistryResponse({ displayName: "Acme" }),
        );
      }
      return HttpClientResponse.fromWeb(request, registryProblem("not_found", 404));
    }),
  );
  const world = makePublishWorld({
    ...(options.settings === undefined ? {} : { settings: options.settings }),
    ...(options.compare === undefined ? {} : { compare: options.compare }),
    httpClient,
    registryUrl: remotePublicationRegistry,
    ...(options.signedOut === true
      ? {}
      : {
          credentials: {
            version: 1,
            registries: {
              [remotePublicationRegistry]: {
                accounts: {
                  [normalizeHandle("@acme")]: {
                    access_token: publicationSessionToken,
                    refresh_token: "SYNTHETIC_PUBLICATION_REFRESH",
                    expires_at: DateTime.makeUnsafe("2099-01-01T00:00:00.000Z"),
                    active: true,
                  },
                },
              },
            },
          },
        }),
  });
  return {
    ...world,
    /** Every Registry request the run issued, in order. */
    requests,
    /** Every archive upload the run dispatched, in order. */
    uploads,
    /** The publication set the Registry previewed. */
    previewed: previewedSet,
    /** Every publication set the run asked the Registry to preview, in order. */
    previewRequests,
    /** How many authoritative previews the run asked the Registry for. */
    previewCount: (): number => previewRequests.length,
  };
};

/** The request a remote publish builds: previewed, unattended, private. */
export const remoteRequest = (overrides: Partial<PublishRequest> = {}): PublishRequest =>
  publishRequest(remotePublicationRegistry, {
    preview: false,
    unattended: true,
    visibility: Option.some("private"),
    ...overrides,
  });

/** The published extension a lifecycle example addresses. */
export const registryTarget = "@acme/skills/review";
/** The Registry path that extension's guidance lives under. */
export const registryTargetPath = `/v1/extensions/${registryTarget.replaceAll("@", "%40")}`;
/** The revision a guidance read observes and the following write is conditioned on. */
export const observedRevision = "opaque-observed-revision";

/** One Registry request a published-extension lifecycle write issued. */
export interface RegistryManagementRequest {
  readonly method: string;
  readonly url: URL;
  readonly ifMatch: string | undefined;
  readonly body: unknown;
}

/**
 * The Registry boundary a published-extension lifecycle write addresses:
 * every request is recorded with the condition it carried and the document it
 * sent, and answered from `respond`. Nothing leaves the process, so the
 * recorded list is the complete account of what the run asked for — including
 * a refusal that happened before any request at all.
 */
export const makeRegistryManagementWorld = (
  respond: (request: RegistryManagementRequest, index: number) => Response,
) => {
  const requests: Array<RegistryManagementRequest> = [];
  const httpClient = HttpClient.make((request) =>
    Effect.sync(() => {
      const url = new URL(request.url);
      for (const [key, value] of request.urlParams)
        url.searchParams.append(key, Redacted.isRedacted(value) ? Redacted.value(value) : value);
      const observed: RegistryManagementRequest = {
        method: request.method,
        url,
        ifMatch: request.headers["if-match"],
        body:
          request.body._tag === "Uint8Array"
            ? JSON.parse(new TextDecoder().decode(request.body.body))
            : undefined,
      };
      requests.push(observed);
      return HttpClientResponse.fromWeb(request, respond(observed, requests.length - 1));
    }),
  );
  const services = Layer.mergeAll(
    Layer.succeed(HttpClient.HttpClient, httpClient),
    RegistryContextTest(testRegistryUrl),
    Layer.provide(
      RegistryClientFactoryTest(Layer.succeed(HttpClient.HttpClient, httpClient)),
      NativePlatformTest,
    ),
  );
  return {
    requests,
    provide: <A, E, R>(effect: Effect.Effect<A, E, R>) => effect.pipe(Effect.provide(services)),
  };
};
