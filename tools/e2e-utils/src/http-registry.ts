import { setTimeout as delay } from "node:timers/promises";
import { startHttpFixture } from "@agentxm/test-support/http-fixture";
/**
 * A minimal HTTP registry for end-to-end tests.
 *
 * The CLI routes `http://` and `https://` sources through its remote registry
 * client, which is a different transport from the `file://` registry every
 * other suite uses: bearer auth, a `PUT` upload with a content digest, and
 * JSON index responses in the registry's wire shape rather than the on-disk
 * one. Nothing exercised that path end to end, so this server implements just
 * enough of the contract for a publish-then-install round trip.
 *
 * Response bodies are hand-written rather than imported: `apps/cli-e2e` may
 * not depend on the product library packages, and an e2e suite that shared the
 * producer's types could not catch a drift between them. Assertions therefore
 * lean on observable CLI behavior — exit codes and materialized files — instead
 * of the response fields.
 */

import * as crypto from "node:crypto";
import * as http from "node:http";
import { unzipSync, zipSync } from "fflate";

const PUBLISH_PATH = /^\/v1\/extensions\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)$/;
const VERSION_PATH = PUBLISH_PATH;
const ARCHIVE_PATH = /^\/v1\/extensions\/([^/]+)\/([^/]+)\/([^/]+)\/([^/]+)\/archive$/;
const INDEX_PATH = /^\/v1\/extensions\/([^/]+)\/([^/]+)\/([^/]+)$/;
const OWNER_PATH = /^\/v1\/owners\/([^/]+)$/;

const decodePathSegment = (segment: string): string => decodeURIComponent(segment);
const TEST_OWNER = "@test";

const TYPE_BY_PLURAL: Readonly<Record<string, string>> = {
  skills: "skill",
  mcps: "mcp-server",
  subagents: "subagent",
  rules: "rule",
  hooks: "hook",
  knowledge: "knowledge",
  packs: "pack",
};

interface PublishRecord {
  readonly owner: string;
  readonly plural: string;
  readonly name: string;
  readonly version: string;
  readonly integrity: string;
  readonly authorization: string | undefined;
  readonly contentType: string | undefined;
  readonly ifMatch: string | undefined;
  readonly publicationSetDigest: string | undefined;
  readonly publicationDescriptorDigest: string | undefined;
  readonly requestedVisibility: string | undefined;
  readonly byteLength: number;
}

/** Every wire arrival, with status zero until its response finishes. */
interface RequestRecord {
  readonly method: string;
  readonly path: string;
  readonly status: number;
  readonly authorization: string | undefined;
  readonly userAgent: string | undefined;
  readonly usagePurpose: string | undefined;
}

export interface HttpRegistry {
  readonly url: string;
  readonly publishes: ReadonlyArray<PublishRecord>;
  readonly requests: ReadonlyArray<RequestRecord>;
  /** Request arrivals include uploads whose response never finishes. */
  readonly requestStarts: ReadonlyArray<{ readonly method: string; readonly path: string }>;
  readonly metadataRequests: ReadonlyArray<ReadonlyArray<string>>;
  readonly metadataPurposes: ReadonlyArray<ReadonlyArray<string>>;
  /** Every refresh token presented to the token endpoint, in order. */
  readonly presentedRefreshTokens: ReadonlyArray<string>;
  /** Every token-exchange request's form fields, in order. */
  readonly tokenExchanges: ReadonlyArray<Readonly<Record<string, string>>>;
  /** Resolves when the next commit-then-hang upload has been stored. */
  readonly nextHungPublish: () => Promise<string>;
  /** Resolves when a download the server was told to hang has arrived. */
  readonly nextHungArchive: () => Promise<string>;
  /** Stop hanging one `plural/name` download so a later run can complete it. */
  readonly resumeArchive: (pluralAndName: string) => void;
  /** Deny content while retaining public selection metadata. */
  readonly denyContent: (pluralAndName: string) => void;
  /** Restore access for the next command against the same registry. */
  readonly allowContent: (pluralAndName: string) => void;
  /** Make the next matching index read return a retryable response. */
  readonly failNextIndex: (pluralAndName: string) => void;
  /** Clone a stored version. A missing source or unusable archive or manifest throws. */
  readonly copyVersion: (
    owner: string,
    plural: string,
    name: string,
    sourceVersion: string,
    targetVersion: string,
  ) => void;
  /** Mark an existing version as yanked. Unknown versions are ignored. */
  readonly yank: (owner: string, plural: string, name: string, version: string) => void;
  /** Terminate hung requests and stop listening. Rejects if shutdown fails. */
  readonly close: () => Promise<void>;
}

export interface HttpRegistryOptions {
  /** Pin registry timestamps to the test clock for release-age scenarios. */
  readonly now?: Date;
  /** Stream the original archive in equal pieces at these offsets in milliseconds. */
  readonly archiveSchedule?: readonly number[];
  readonly onArchiveWrite?: (bytesSent: number, total: number, elapsedMs: number) => void;
  readonly onArchiveDisconnect?: () => void;
  readonly onContentDenied?: (name: string) => void;
  /** Hold a selected index response to observe independent resolution requests. */
  readonly beforeIndexResponse?: ((pluralAndName: string) => Promise<void> | void) | undefined;
  /** Test-only delay used to make an unordered pack upload fail deterministically. */
  readonly publishDelayMsByPlural?: Readonly<Record<string, number>> | undefined;
  /** Fail the first upload for each plural/name key, then allow recovery. */
  readonly failPublishOnce?: ReadonlyArray<string> | undefined;
  /** Reject every matching upload as invalid without creating a version. */
  readonly rejectPublish?: ReadonlyArray<string> | undefined;
  /**
   * Store the first upload for each plural/name key and never respond — the
   * commit-before-response ambiguity a client cannot distinguish from a lost
   * request.
   */
  readonly commitThenHangPublishOnce?: ReadonlyArray<string> | undefined;
  /** Commit then close the socket before headers, forcing ambiguous-dispatch readback. */
  readonly commitThenDisconnectPublishOnce?: ReadonlyArray<string> | undefined;
  /**
   * Accept the archive download for each `plural/name` key and never answer
   * it — the point at which one closure has settled and the next is in flight,
   * so an interruption lands mid-apply rather than mid-planning.
   */
  readonly hangArchive?: ReadonlyArray<string> | undefined;
  /** Reject a pack until every dependency named by its archive exists. */
  readonly enforcePackDependencies?: boolean | undefined;
  /** Observe an authorized archive request before its response is sent. */
  readonly onArchiveRequest?: ((pluralAndName: string) => void) | undefined;
  /** Return a deliberately unusable publish-preview contract or HTTP failure. */
  readonly publishPreviewMode?:
    "unavailable" | "incomplete" | "missing" | "service-unavailable" | undefined;
  /** Map bearer tokens to the owner whose private extensions they may read. */
  readonly tokenOwners?: Readonly<Record<string, string>> | undefined;
  /**
   * Serve one signed-in session whose refresh tokens rotate with reuse
   * detection: a refresh token is good once, and presenting a spent one ends
   * the whole session. `GET /v1/auth/me` answers only the current access token.
   */
  readonly rotatingSession?:
    | {
        readonly accessToken: string;
        readonly refreshToken: string;
        /** Hold each grant open this long, so concurrent invocations overlap it. */
        readonly grantDelayMs: number;
      }
    | undefined;
  /**
   * Accept one CI identity token in an RFC 8693 token exchange whose audience
   * is this Registry, and issue `accessToken` as a workload token acting for
   * `@test` under the trusted publisher `publisherName`; with `refuse`, refuse
   * every exchange as `invalid_grant`, as the Registry does when no trusted
   * publisher matches.
   */
  readonly trustedPublishing?:
    | {
        readonly subjectToken: string;
        readonly accessToken: string;
        readonly publisherName: string;
        readonly refuse?: boolean | undefined;
      }
    | undefined;
}

const TOKEN_EXCHANGE_GRANT = "urn:ietf:params:oauth:grant-type:token-exchange";

interface StoredVersion {
  readonly version: string;
  readonly integrity: string;
  readonly archive: Buffer;
  readonly published: string;
  readonly dependencies?: Readonly<Record<string, unknown>>;
  readonly yankedAt?: string;
}

const readBody = async (request: http.IncomingMessage): Promise<Buffer> => {
  const chunks: Array<Buffer> = [];
  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
  }
  return Buffer.concat(chunks);
};

const sha512Integrity = (archive: Buffer): string =>
  `sha512-${crypto.createHash("sha512").update(archive).digest("base64")}`;

const sendJson = (response: http.ServerResponse, status: number, body: unknown) => {
  const payload = JSON.stringify(body);
  response.writeHead(status, {
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(payload)),
  });
  response.end(payload);
};

const PROBLEM_BY_STATUS: Readonly<
  Record<number, { readonly type: string; readonly code: string }>
> = {
  401: { type: "unauthorized", code: "unauthorized" },
  404: { type: "not_found", code: "not_found" },
  409: { type: "conflict", code: "publish_publish_conflict" },
  412: { type: "publish_precondition_changed", code: "publish_precondition_changed" },
  422: { type: "unprocessable_entity", code: "publish_integrity_mismatch" },
};

/** Declared product failures use their native type; transport failures use about:blank. */
const sendProblem = (response: http.ServerResponse, status: number, detail: string) => {
  const problem = PROBLEM_BY_STATUS[status];
  sendJson(response, status, {
    type:
      problem === undefined
        ? "about:blank"
        : `https://registry.agentxm.ai/v1/problems/${problem.type}`,
    status,
    detail,
    ...(problem === undefined ? {} : { code: problem.code }),
  });
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

interface PreviewTarget {
  readonly owner: string;
  readonly type: string;
  readonly name: string;
  readonly version: string;
}

interface PreviewDependency {
  readonly owner: string;
  readonly type: string;
  readonly name: string;
  readonly range: string;
}

interface PreviewDescriptor {
  readonly target: PreviewTarget;
  readonly participation: "publish" | "verified-existing";
  readonly archiveSha256Hex?: string;
  readonly visibility: {
    readonly intent: {
      readonly value: "public" | "private";
      readonly source: "manifest" | "workspace";
      readonly fingerprint: string;
    } | null;
    readonly request: "public" | "private" | null;
  };
  readonly pack?: { readonly dependencies: ReadonlyArray<PreviewDependency> };
}

const compareText = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

const parsePreviewDescriptor = (value: unknown): PreviewDescriptor | undefined => {
  if (!isRecord(value) || !isRecord(value["target"])) return undefined;
  const target = value["target"];
  if (
    typeof target["owner"] !== "string" ||
    typeof target["type"] !== "string" ||
    typeof target["name"] !== "string" ||
    typeof target["version"] !== "string" ||
    (value["participation"] !== "publish" && value["participation"] !== "verified-existing")
  ) {
    return undefined;
  }
  const archiveSha256Hex = value["archiveSha256Hex"];
  if (archiveSha256Hex !== undefined && typeof archiveSha256Hex !== "string") return undefined;
  const visibilityValue = value["visibility"];
  if (!isRecord(visibilityValue)) return undefined;
  const request = visibilityValue["request"];
  if (request !== null && request !== "public" && request !== "private") return undefined;
  const intentValue = visibilityValue["intent"];
  let intent: PreviewDescriptor["visibility"]["intent"] = null;
  if (intentValue !== null) {
    if (
      !isRecord(intentValue) ||
      (intentValue["value"] !== "public" && intentValue["value"] !== "private") ||
      (intentValue["source"] !== "manifest" && intentValue["source"] !== "workspace") ||
      typeof intentValue["fingerprint"] !== "string"
    ) {
      return undefined;
    }
    intent = {
      value: intentValue["value"],
      source: intentValue["source"],
      fingerprint: intentValue["fingerprint"],
    };
  }
  const packValue = value["pack"];
  let pack: PreviewDescriptor["pack"];
  if (packValue !== undefined) {
    if (!isRecord(packValue) || !Array.isArray(packValue["dependencies"])) return undefined;
    const dependencies: Array<PreviewDependency> = [];
    for (const dependency of packValue["dependencies"]) {
      if (
        !isRecord(dependency) ||
        typeof dependency["owner"] !== "string" ||
        typeof dependency["type"] !== "string" ||
        typeof dependency["name"] !== "string" ||
        typeof dependency["range"] !== "string"
      ) {
        return undefined;
      }
      dependencies.push({
        owner: dependency["owner"],
        type: dependency["type"],
        name: dependency["name"],
        range: dependency["range"],
      });
    }
    pack = { dependencies };
  }
  return {
    target: {
      owner: target["owner"],
      type: target["type"],
      name: target["name"],
      version: target["version"],
    },
    participation: value["participation"],
    ...(archiveSha256Hex === undefined ? {} : { archiveSha256Hex }),
    visibility: { intent, request },
    ...(pack === undefined ? {} : { pack }),
  };
};

const normalizeDescriptor = (descriptor: PreviewDescriptor): PreviewDescriptor => ({
  target: descriptor.target,
  participation: descriptor.participation,
  visibility: descriptor.visibility,
  ...(descriptor.archiveSha256Hex === undefined
    ? {}
    : { archiveSha256Hex: descriptor.archiveSha256Hex }),
  ...(descriptor.pack === undefined
    ? {}
    : {
        pack: {
          dependencies: [...descriptor.pack.dependencies].sort(
            (left, right) =>
              compareText(left.owner, right.owner) ||
              compareText(left.type, right.type) ||
              compareText(left.name, right.name) ||
              compareText(left.range, right.range),
          ),
        },
      }),
});

const sha256Json = (value: unknown): string =>
  crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");

const descriptorDigest = (descriptor: PreviewDescriptor): string =>
  sha256Json({ contract: "publication-set-v2", descriptor: normalizeDescriptor(descriptor) });

const publicationSetDigest = (descriptors: ReadonlyArray<PreviewDescriptor>): string =>
  sha256Json({
    contract: "publication-set-v2",
    candidates: descriptors
      .map(normalizeDescriptor)
      .sort(
        (left, right) =>
          compareText(left.target.owner, right.target.owner) ||
          compareText(left.target.type, right.target.type) ||
          compareText(left.target.name, right.target.name) ||
          compareText(left.target.version, right.target.version),
      ),
  });

const packDependencyConstraints = (archive: Buffer): Readonly<Record<string, unknown>> => {
  const entries = unzipSync(archive);
  const manifestBytes = entries["pack.json"];
  if (manifestBytes === undefined) throw new Error("Pack archive has no pack.json");
  const manifest: unknown = JSON.parse(new TextDecoder().decode(manifestBytes));
  if (!isRecord(manifest) || !isRecord(manifest["dependencies"])) return {};
  return manifest["dependencies"];
};

/**
 * Starts a registry on an ephemeral loopback port. Extensions are keyed by
 * owner/plural/name and held in memory for the lifetime of the server.
 * Requires IPv6 loopback. Listen or address discovery failures reject. Close the registry
 * after the test, including when assertions fail.
 *
 * @example
 * ```ts
 * import { startHttpRegistry } from "@agentxm/e2e-utils/http-registry";
 * const registry = await startHttpRegistry();
 * try {
 *   registry.failNextIndex("skills/example");
 *   await fetch(registry.url + "/v1/extensions/@test/skills/example");
 * } finally {
 *   await registry.close();
 * }
 * ```
 */
export const startHttpRegistry = async (
  options: HttpRegistryOptions = {},
): Promise<HttpRegistry> => {
  const now = options.now?.toISOString();
  const extensions = new Map<string, Array<StoredVersion>>();
  const extensionVisibilities = new Map<string, "public" | "private">();
  const previewBindings = new Map<
    string,
    { readonly condition: string; readonly setDigest: string; readonly descriptorDigest: string }
  >();
  const publishes: Array<PublishRecord> = [];
  const deniedContent = new Set<string>();
  const pendingPublishFailures = new Set(options.failPublishOnce ?? []);
  const pendingIndexFailures = new Set<string>();
  const rejectedPublishes = new Set(options.rejectPublish ?? []);
  const pendingPublishHangs = new Set(options.commitThenHangPublishOnce ?? []);
  const pendingPublishDisconnects = new Set(options.commitThenDisconnectPublishOnce ?? []);
  const hangingArchives = new Set(options.hangArchive ?? []);
  let hangWaiters: Array<(key: string) => void> = [];
  const notifyHungPublish = (hungKey: string) => {
    const waiters = hangWaiters;
    hangWaiters = [];
    for (const resolve of waiters) resolve(hungKey);
  };
  let archiveHangWaiters: Array<(key: string) => void> = [];
  const notifyHungArchive = (hungKey: string) => {
    const waiters = archiveHangWaiters;
    archiveHangWaiters = [];
    for (const resolve of waiters) resolve(hungKey);
  };
  const requests: Array<RequestRecord> = [];
  const requestStarts: Array<{ readonly method: string; readonly path: string }> = [];
  const metadataRequests: Array<ReadonlyArray<string>> = [];
  const metadataPurposes: Array<ReadonlyArray<string>> = [];
  const presentedRefreshTokens: Array<string> = [];
  const tokenExchanges: Array<Readonly<Record<string, string>>> = [];
  let session =
    options.rotatingSession === undefined
      ? undefined
      : {
          accessToken: options.rotatingSession.accessToken,
          refreshToken: options.rotatingSession.refreshToken,
          rotations: 0,
        };
  const trustedPublishing = options.trustedPublishing;
  const tokenOwners: Readonly<Record<string, string>> = {
    "e2e-test-token": TEST_OWNER,
    ...(trustedPublishing === undefined || trustedPublishing.refuse === true
      ? {}
      : { [trustedPublishing.accessToken]: TEST_OWNER }),
    ...options.tokenOwners,
  };

  const key = (owner: string, plural: string, name: string) => `${owner}/${plural}/${name}`;
  const targetKey = (owner: string, plural: string, name: string, version: string) =>
    `${key(owner, plural, name)}@${version}`;

  // A client disconnect can still commit a publication. Only closing the
  // fixture cancels simulated server work.
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://registry.test");
    const pathname = url.pathname;
    requestStarts.push({ method: request.method ?? "UNKNOWN", path: pathname });
    const observedRequest = {
      method: request.method ?? "UNKNOWN",
      path: pathname,
      status: 0,
      authorization: request.headers.authorization,
      userAgent: request.headers["user-agent"],
      usagePurpose:
        typeof request.headers["x-agentxm-usage-purpose"] === "string"
          ? request.headers["x-agentxm-usage-purpose"]
          : undefined,
    };
    requests.push(observedRequest);
    response.on("finish", () => {
      observedRequest.status = response.statusCode;
    });

    void (async () => {
      if (
        trustedPublishing !== undefined &&
        request.method === "POST" &&
        pathname === "/v1/auth/token"
      ) {
        const form = new URLSearchParams((await readBody(request)).toString("utf8"));
        tokenExchanges.push(Object.fromEntries(form));
        const accepted =
          trustedPublishing.refuse !== true &&
          form.get("grant_type") === TOKEN_EXCHANGE_GRANT &&
          form.get("subject_token") === trustedPublishing.subjectToken &&
          form.get("subject_token_type") === "urn:ietf:params:oauth:token-type:jwt" &&
          form.getAll("resource").length === 1 &&
          form.get("resource") === `http://${request.headers.host ?? ""}/${TEST_OWNER}` &&
          form.get("audience") === `http://${request.headers.host ?? ""}`;
        if (!accepted) {
          // The refusal never says whether a trusted publisher exists.
          sendJson(response, 400, {
            kind: "TokenOAuthError",
            error: "invalid_grant",
            error_description: "The subject token was not accepted.",
          });
          return;
        }
        sendJson(response, 200, {
          access_token: trustedPublishing.accessToken,
          issued_token_type: "urn:ietf:params:oauth:token-type:access_token",
          token_type: "Bearer",
          expires_in: 900,
          expires_at: "2099-01-01T00:15:00.000Z",
          scope: "extensions:publish:version",
        });
        return;
      }

      if (
        trustedPublishing !== undefined &&
        request.method === "GET" &&
        pathname === "/v1/auth/me" &&
        request.headers.authorization === `Bearer ${trustedPublishing.accessToken}`
      ) {
        sendJson(response, 200, {
          principal: {
            kind: "trusted_publisher",
            owner: { kind: "organization", handle: TEST_OWNER },
          },
          token: {
            id: "tok_01h455vb4pexka56gq5w2r7cpc",
            type: "oidc",
            name: trustedPublishing.publisherName,
            prefix: null,
            permissions: { owners: [TEST_OWNER], extensions: [], permission: "publish" },
            authority: "limited",
            expiresAt: "2099-01-01T00:15:00.000Z",
            approvedAt: null,
            trustedPublisher: {
              id: "tpub_01h455vb4pexka56gq5w2r7cpc",
              name: trustedPublishing.publisherName,
            },
          },
        });
        return;
      }

      if (
        options.rotatingSession !== undefined &&
        request.method === "POST" &&
        pathname === "/v1/auth/token"
      ) {
        const form = new URLSearchParams((await readBody(request)).toString("utf8"));
        const presented = form.get("refresh_token") ?? "";
        presentedRefreshTokens.push(presented);
        await delay(options.rotatingSession.grantDelayMs, undefined, { signal });
        if (session === undefined || presented !== session.refreshToken) {
          // Reuse detection: a refresh token that is not the current one ends
          // the session for every holder.
          session = undefined;
          sendJson(response, 400, {
            kind: "TokenOAuthError",
            error: "invalid_grant",
            error_description: "Refresh token expired, revoked, or already used.",
          });
          return;
        }
        const rotations = session.rotations + 1;
        session = {
          accessToken: `${options.rotatingSession.accessToken}-r${String(rotations)}`,
          refreshToken: `${options.rotatingSession.refreshToken}-r${String(rotations)}`,
          rotations,
        };
        sendJson(response, 200, {
          access_token: session.accessToken,
          refresh_token: session.refreshToken,
          token_type: "Bearer",
          expires_in: 3600,
          expires_at: "2099-01-01T00:00:00.000Z",
        });
        return;
      }

      if (
        options.rotatingSession !== undefined &&
        request.method === "GET" &&
        pathname === "/v1/auth/me"
      ) {
        if (
          session === undefined ||
          request.headers.authorization !== `Bearer ${session.accessToken}`
        ) {
          sendProblem(response, 401, "The credential was rejected.");
          return;
        }
        sendJson(response, 200, {
          principal: { kind: "user" },
          user: { id: "user_01h455vb4pexka56gq5w2r7cpc", handle: TEST_OWNER, email: null },
          token: {
            id: "ses_01h455vb4pexka56gq5w2r7cpc",
            type: "session",
            name: null,
            prefix: null,
            permissions: null,
            authority: "account",
            expiresAt: "2099-01-01T00:00:00.000Z",
            approvedAt: null,
            trustedPublisher: null,
          },
        });
        return;
      }

      if (request.method === "POST" && pathname === "/v1/publish-previews") {
        if (options.publishPreviewMode === "missing") {
          sendProblem(response, 404, "Publish previews are not supported.");
          return;
        }
        if (request.headers.authorization === undefined) {
          sendProblem(response, 401, "Publishing requires a bearer token.");
          return;
        }
        if (options.publishPreviewMode === "service-unavailable") {
          response.setHeader("x-request-id", "fc9c43e7-e99a-46ee-a55c-c0e8ef747c65");
          sendJson(response, 503, {
            type: "https://registry.agentxm.ai/v1/problems/service_unavailable",
            title: "Service Unavailable",
            status: 503,
            detail: "Publish admission is temporarily unavailable.",
            code: "service_unavailable",
            internalDiagnostic: "must-not-leak",
          });
          return;
        }
        const body: unknown = JSON.parse((await readBody(request)).toString("utf8"));
        if (!isRecord(body) || !Array.isArray(body["candidates"])) {
          sendProblem(response, 400, "Publish preview candidates are required.");
          return;
        }
        const descriptors = body["candidates"].map(parsePreviewDescriptor);
        if (descriptors.some((descriptor) => descriptor === undefined)) {
          sendProblem(response, 400, "Invalid publication descriptor.");
          return;
        }
        const completeDescriptors = descriptors.flatMap((descriptor) =>
          descriptor === undefined ? [] : [descriptor],
        );
        const setDigest = publicationSetDigest(completeDescriptors);
        const previews = completeDescriptors.map((candidate) => {
          const { owner, type, name, version } = candidate.target;
          const plural = Object.entries(TYPE_BY_PLURAL).find(([, value]) => value === type)?.[0];
          if (plural === undefined) throw new Error(`Unknown extension type ${type}`);
          const extensionKey = key(owner, plural, name);
          const existingVisibility = extensionVisibilities.get(extensionKey);
          const desiredVisibility =
            candidate.visibility.intent?.value ?? candidate.visibility.request ?? "public";
          const visibility =
            existingVisibility === undefined
              ? {
                  value: desiredVisibility,
                  disposition: "establish",
                  source:
                    candidate.visibility.intent?.source ??
                    (candidate.visibility.request === null ? "platform" : "explicit"),
                }
              : {
                  value: existingVisibility,
                  disposition: "preserve",
                  source: "existing",
                };
          const condition = `"e2e-${crypto
            .createHash("sha256")
            .update(`${targetKey(owner, plural, name, version)}:${JSON.stringify(visibility)}`)
            .digest("hex")}"`;
          const candidateDigest = descriptorDigest(candidate);
          if (candidate.participation === "publish") {
            previewBindings.set(targetKey(owner, plural, name, version), {
              condition,
              setDigest,
              descriptorDigest: candidateDigest,
            });
          }
          return {
            kind: "resolved",
            target: { owner, type, name, version },
            participation: candidate.participation,
            descriptorDigest: candidateDigest,
            visibility: {
              target: `${owner}/${plural}/${name}`,
              intent: candidate.visibility.intent,
              request: candidate.visibility.request,
              resolved: visibility,
              actual:
                existingVisibility === undefined
                  ? null
                  : { value: existingVisibility, revision: '"e2e-visibility-revision"' },
              comparison:
                existingVisibility === undefined
                  ? "not-established"
                  : candidate.visibility.intent === null && candidate.visibility.request === null
                    ? "unconfigured"
                    : desiredVisibility === existingVisibility
                      ? "match"
                      : "drift",
              findings: [],
            },
            ...(candidate.participation === "publish" ? { condition } : {}),
          };
        });
        const packs = completeDescriptors
          .filter(
            (descriptor) =>
              descriptor.target.type === "pack" && descriptor.participation === "publish",
          )
          .map((descriptor) => ({
            target: descriptor.target,
            status: "admitted",
            findings: [],
            resolutions: (descriptor.pack?.dependencies ?? []).flatMap((dependency) => {
              const selected = completeDescriptors.find(
                (candidate) =>
                  candidate.target.owner === dependency.owner &&
                  candidate.target.type === dependency.type &&
                  candidate.target.name === dependency.name,
              );
              return selected === undefined
                ? []
                : [{ dependency, effectiveVersion: selected.target.version }];
            }),
          }));
        if (options.publishPreviewMode === "unavailable") {
          sendJson(response, 200, {
            contract: "publication-set-v2",
            publicationSetDigest: setDigest,
            status: "blocked",
            candidates: previews.map((preview) => ({
              kind: "unavailable",
              target: preview.target,
              participation: preview.participation,
              descriptorDigest: preview.descriptorDigest,
              code: "publish/target-unavailable",
              visibility: {
                target: preview.visibility.target,
                unavailable: true,
                findings: [
                  {
                    code: "visibility/unavailable",
                    severity: "error",
                    message: "Visibility is unavailable.",
                  },
                ],
              },
            })),
            packs,
          });
          return;
        }
        sendJson(response, 200, {
          contract: "publication-set-v2",
          publicationSetDigest: setDigest,
          status: "admitted",
          candidates:
            options.publishPreviewMode === "incomplete" ? previews.slice(0, -1) : previews,
          packs,
        });
        return;
      }

      if (request.method === "PUT") {
        const match = PUBLISH_PATH.exec(pathname);
        if (match === null) {
          sendProblem(response, 404, `No publish route for ${pathname}`);
          return;
        }
        const [, encodedOwner = "", encodedPlural = "", encodedName = "", encodedVersion = ""] =
          match;
        const owner = decodePathSegment(encodedOwner);
        const plural = decodePathSegment(encodedPlural);
        const name = decodePathSegment(encodedName);
        const version = decodePathSegment(encodedVersion);
        const type = TYPE_BY_PLURAL[plural];
        if (type === undefined) {
          sendProblem(response, 404, `Unknown extension type segment "${plural}"`);
          return;
        }
        if (request.headers.authorization === undefined) {
          sendProblem(response, 401, "Publishing requires a bearer token.");
          return;
        }
        const expectedBinding = previewBindings.get(targetKey(owner, plural, name, version));
        if (
          expectedBinding === undefined ||
          request.headers["if-match"] !== expectedBinding.condition ||
          request.headers["x-axm-publication-set-digest"] !== expectedBinding.setDigest ||
          request.headers["x-axm-publication-descriptor-digest"] !==
            expectedBinding.descriptorDigest
        ) {
          sendProblem(response, 412, "Publish preview condition is missing or stale.");
          return;
        }

        const archive = await readBody(request);
        const integrity = sha512Integrity(archive);
        const failureKey = `${plural}/${name}`;
        const dependencies = plural === "packs" ? packDependencyConstraints(archive) : undefined;
        if (rejectedPublishes.has(failureKey)) {
          sendProblem(response, 422, `Injected publish rejection for ${failureKey}.`);
          return;
        }
        if (pendingPublishFailures.delete(failureKey)) {
          sendProblem(response, 500, `Injected one-time publish failure for ${failureKey}.`);
          return;
        }
        if (plural === "packs" && options.enforcePackDependencies === true) {
          const missing = Object.keys(dependencies ?? {}).filter((dependency) => {
            const dependencyVersions = extensions.get(dependency);
            return dependencyVersions === undefined || dependencyVersions.length === 0;
          });
          if (missing.length > 0) {
            sendProblem(
              response,
              409,
              `Pack dependencies are not published: ${missing.join(", ")}`,
            );
            return;
          }
        }
        const delayMs = options.publishDelayMsByPlural?.[plural] ?? 0;
        if (delayMs > 0) {
          await delay(delayMs, undefined, { signal });
        }
        const extensionKey = key(owner, plural, name);
        const versions = extensions.get(extensionKey) ?? [];
        if (versions.some((entry) => entry.version === version)) {
          sendProblem(response, 409, `Version ${version} already exists.`);
          return;
        }
        const published = now ?? "2026-01-01T00:00:00.000Z";
        const existingVisibility = extensionVisibilities.get(extensionKey);
        const requestedVisibility = url.searchParams.get("visibility");
        if (existingVisibility !== undefined && requestedVisibility !== null) {
          sendProblem(response, 409, "Initial visibility is only valid for a new extension.");
          return;
        }
        const establishedVisibility =
          requestedVisibility === "public" || requestedVisibility === "private"
            ? requestedVisibility
            : "public";
        const resolvedVisibility = existingVisibility ?? establishedVisibility;
        versions.push({
          version,
          integrity,
          archive,
          published,
          ...(dependencies === undefined ? {} : { dependencies }),
        });
        extensions.set(extensionKey, versions);
        extensionVisibilities.set(extensionKey, resolvedVisibility);
        publishes.push({
          owner,
          plural,
          name,
          version,
          integrity,
          authorization: request.headers.authorization,
          contentType: request.headers["content-type"],
          ifMatch: request.headers["if-match"],
          publicationSetDigest: request.headers["x-axm-publication-set-digest"],
          publicationDescriptorDigest: request.headers["x-axm-publication-descriptor-digest"],
          requestedVisibility: requestedVisibility ?? undefined,
          byteLength: archive.byteLength,
        });

        if (pendingPublishDisconnects.delete(failureKey)) {
          response.destroy();
          return;
        }

        // Commit-then-hang: the version is durably stored above, but the
        // response is never written — from the client's side this upload is
        // indistinguishable from one the registry never processed.
        if (pendingPublishHangs.delete(failureKey)) {
          notifyHungPublish(failureKey);
          return;
        }

        sendJson(response, 201, {
          owner,
          type,
          name,
          version,
          integrity,
          sha256Hex: crypto.createHash("sha256").update(archive).digest("hex"),
          publishedAt: published,
          visibility:
            existingVisibility === undefined
              ? {
                  value: resolvedVisibility,
                  disposition: "establish",
                  source: requestedVisibility === null ? "platform" : "explicit",
                }
              : { value: existingVisibility, disposition: "preserve", source: "existing" },
          warnings: [],
          links: { html: `https://example.test/${owner}/${plural}/${name}` },
        });
        return;
      }

      if (
        request.method !== "GET" &&
        request.method !== "HEAD" &&
        !(request.method === "POST" && pathname === "/v1/resolutions")
      ) {
        sendProblem(response, 405, `Unsupported method ${request.method ?? "unknown"}`);
        return;
      }

      const ownerMatch = OWNER_PATH.exec(pathname);
      if (ownerMatch !== null) {
        const [, encodedOwner = ""] = ownerMatch;
        const owner = decodePathSegment(encodedOwner);
        if (owner !== TEST_OWNER) {
          sendProblem(response, 404, `No owner ${owner}`);
          return;
        }
        sendJson(response, 200, { displayName: "Test Owner" });
        return;
      }

      // A read is anonymous only when no credential was presented. A bearer
      // this Registry cannot resolve is rejected, never served as anonymous.
      const authorization = request.headers.authorization;
      const requesterOwner =
        authorization === undefined
          ? undefined
          : session !== undefined && authorization === `Bearer ${session.accessToken}`
            ? TEST_OWNER
            : authorization.startsWith("Bearer ")
              ? tokenOwners[authorization.slice("Bearer ".length)]
              : undefined;
      if (authorization !== undefined && requesterOwner === undefined) {
        sendProblem(response, 401, "The credential was rejected.");
        return;
      }
      const canRead = (owner: string, plural: string, name: string): boolean =>
        extensionVisibilities.get(key(owner, plural, name)) !== "private" ||
        requesterOwner === owner;

      if (request.method === "POST" && pathname === "/v1/resolutions") {
        let body: unknown;
        try {
          body = JSON.parse((await readBody(request)).toString("utf8"));
        } catch {
          sendProblem(response, 400, "Invalid batch metadata request.");
          return;
        }
        if (!isRecord(body) || !Array.isArray(body["items"])) {
          sendProblem(response, 400, "Invalid batch metadata items.");
          return;
        }
        const items: ReadonlyArray<unknown> = body["items"];
        const identities: string[] = [];
        const purposes: string[] = [];
        for (const item of items) {
          if (!isRecord(item) || !isRecord(item["identity"])) {
            sendProblem(response, 400, "Invalid batch metadata item.");
            return;
          }
          const identity = item["identity"];
          if (
            typeof item["key"] !== "string" ||
            typeof body["purpose"] !== "string" ||
            typeof identity["owner"] !== "string" ||
            typeof identity["type"] !== "string" ||
            typeof identity["name"] !== "string"
          ) {
            sendProblem(response, 400, "Invalid batch metadata identity.");
            return;
          }
          identities.push(`${identity["owner"]}/${identity["type"]}/${identity["name"]}`);
          purposes.push(body["purpose"]);
        }
        metadataRequests.push(identities);
        metadataPurposes.push(purposes);
        await Promise.all(
          identities.map((identity) => {
            const [, type = "", name = ""] = identity.split("/");
            const plural = Object.entries(TYPE_BY_PLURAL).find(([, value]) => value === type)?.[0];
            return plural === undefined
              ? undefined
              : options.beforeIndexResponse?.(`${plural}/${name}`);
          }),
        );
        const observedAt = now ?? "2026-09-22T00:00:00.000Z";
        const validUntil = "2099-01-01T00:00:00.000Z";
        const results = items.map((item) => {
          if (!isRecord(item) || !isRecord(item["identity"])) {
            throw new Error("Validated batch item was lost.");
          }
          const identity = item["identity"];
          const owner = identity["owner"];
          const type = identity["type"];
          const name = identity["name"];
          if (typeof owner !== "string" || typeof type !== "string" || typeof name !== "string") {
            throw new Error("Validated batch identity was lost.");
          }
          const plural = Object.entries(TYPE_BY_PLURAL).find(([, value]) => value === type)?.[0];
          const versions =
            plural === undefined ? undefined : extensions.get(key(owner, plural, name));
          if (
            plural === undefined ||
            versions === undefined ||
            versions.length === 0 ||
            !canRead(owner, plural, name)
          ) {
            return { key: item["key"], outcome: "unavailable" };
          }
          const accepted = item["accepted"];
          if (body["purpose"] === "authorize-exact") {
            if (deniedContent.has(`${plural}/${name}`)) {
              options.onContentDenied?.(`${plural}/${name}`);
              return { key: item["key"], outcome: "unavailable" };
            }
            if (!isRecord(accepted)) return { key: item["key"], outcome: "unavailable" };
            const exact = versions.find((entry) => entry.version === accepted["version"]);
            if (
              exact === undefined ||
              exact.integrity !== accepted["integrity"] ||
              item["expectedPublisherBinding"] !== "hbnd_e2e"
            ) {
              return { key: item["key"], outcome: "unavailable" };
            }
            return {
              key: item["key"],
              outcome: "allowed",
              identity,
              publisherBindingId: "hbnd_e2e",
              accepted,
              yanked: exact.yankedAt !== undefined,
              observedAt,
            };
          }
          const visibility = extensionVisibilities.get(key(owner, plural, name)) ?? "public";
          const revision = crypto
            .createHash("sha256")
            .update(JSON.stringify({ visibility, versions }))
            .digest("hex");
          const current = {
            publisherBindingId: "hbnd_e2e",
            visibility,
            archival: null,
            deprecation: null,
            revision,
            observedAt,
            validUntil,
          };
          if (item["knownRevision"] === revision) {
            return { key: item["key"], outcome: "unchanged", ...current };
          }
          return {
            key: item["key"],
            outcome: "metadata",
            page: {
              ...current,
              versions: versions.map((entry) => ({
                version: entry.version,
                published: entry.published,
                integrity: entry.integrity,
                ...(entry.dependencies === undefined ? {} : { dependencies: entry.dependencies }),
                ...(entry.yankedAt === undefined ? {} : { yankedAt: entry.yankedAt }),
              })),
              continuation: null,
            },
          };
        });
        sendJson(response, 200, {
          schemaVersion: 2,
          purpose: body["purpose"],
          ...(body["purpose"] === "select" ? { selectionPolicyVersion: "1" } : {}),
          observedAt,
          results,
        });
        return;
      }

      const archiveMatch = ARCHIVE_PATH.exec(pathname);
      if (archiveMatch !== null) {
        const [, encodedOwner = "", encodedPlural = "", encodedName = "", encodedVersion = ""] =
          archiveMatch;
        const owner = decodePathSegment(encodedOwner);
        const plural = decodePathSegment(encodedPlural);
        const name = decodePathSegment(encodedName);
        const version = decodePathSegment(encodedVersion);
        const stored = extensions
          .get(key(owner, plural, name))
          ?.find((entry) => entry.version === version);
        if (
          stored === undefined ||
          !canRead(owner, plural, name) ||
          deniedContent.has(`${plural}/${name}`)
        ) {
          sendProblem(response, 404, `No archive for ${plural}/${name}@${version}`);
          return;
        }
        const headers = {
          "content-type": "application/zip",
          "content-length": String(stored.archive.byteLength),
          "x-integrity": stored.integrity,
        };
        if (request.method === "HEAD") {
          response.writeHead(200, headers);
          response.end();
          return;
        }
        options.onArchiveRequest?.(`${plural}/${name}`);
        if (hangingArchives.has(`${plural}/${name}`)) {
          // Accepted and never answered: the download stays in flight so the
          // caller can interrupt the invocation at a known point.
          notifyHungArchive(`${plural}/${name}`);
          return;
        }
        response.writeHead(200, headers);
        const schedule = options.archiveSchedule;
        if (schedule && schedule.length > 0) {
          const started = performance.now();
          const disconnected = new AbortController();
          response.once("close", () => {
            if (!response.writableFinished) {
              disconnected.abort();
              options.onArchiveDisconnect?.();
            }
          });
          const active = AbortSignal.any([signal, disconnected.signal]);
          let sent = 0;
          for (const [index, offset] of schedule.entries()) {
            await delay(Math.max(0, offset - (performance.now() - started)), undefined, {
              signal: active,
            }).catch((cause: unknown) => {
              if (!active.aborted) throw cause;
            });
            if (active.aborted || response.destroyed) return;
            const end = Math.floor((stored.archive.length * (index + 1)) / schedule.length);
            response.write(stored.archive.subarray(sent, end));
            sent = end;
            options.onArchiveWrite?.(
              sent,
              stored.archive.length,
              Math.round(performance.now() - started),
            );
          }
          response.end();
          return;
        }
        response.end(stored.archive);
        return;
      }

      const versionMatch = VERSION_PATH.exec(pathname);
      if (versionMatch !== null) {
        const [, encodedOwner = "", encodedPlural = "", encodedName = "", encodedVersion = ""] =
          versionMatch;
        const owner = decodePathSegment(encodedOwner);
        const plural = decodePathSegment(encodedPlural);
        const name = decodePathSegment(encodedName);
        const version = decodePathSegment(encodedVersion);
        const type = TYPE_BY_PLURAL[plural];
        const stored = extensions
          .get(key(owner, plural, name))
          ?.find((entry) => entry.version === version);
        if (type === undefined || stored === undefined || !canRead(owner, plural, name)) {
          sendProblem(response, 404, `No version for ${plural}/${name}@${version}`);
          return;
        }
        sendJson(response, 200, {
          name,
          owner,
          type,
          version: stored.version,
          published: stored.published,
          publisherBindingId: "hbnd_e2e",
          integrity: stored.integrity,
          yankedAt: stored.yankedAt,
        });
        return;
      }

      const indexMatch = INDEX_PATH.exec(pathname);
      if (indexMatch !== null) {
        const [, encodedOwner = "", encodedPlural = "", encodedName = ""] = indexMatch;
        const owner = decodePathSegment(encodedOwner);
        const plural = decodePathSegment(encodedPlural);
        const name = decodePathSegment(encodedName);
        if (pendingIndexFailures.delete(`${plural}/${name}`)) {
          response.setHeader("retry-after", "2");
          sendJson(response, 503, {
            type: "https://registry.agentxm.ai/v1/problems/service_unavailable",
            title: "Service Unavailable",
            status: 503,
            detail: "Retry this metadata request.",
            code: "service_unavailable",
          });
          return;
        }
        const type = TYPE_BY_PLURAL[plural];
        const versions = extensions.get(key(owner, plural, name));
        if (
          type === undefined ||
          versions === undefined ||
          versions.length === 0 ||
          !canRead(owner, plural, name)
        ) {
          sendProblem(response, 404, `No extension ${plural}/${name}`);
          return;
        }
        await options.beforeIndexResponse?.(`${plural}/${name}`);
        sendJson(response, 200, {
          name,
          owner,
          type,
          publisherBindingId: "hbnd_e2e",
          visibility: extensionVisibilities.get(key(owner, plural, name)) ?? "public",
          archival: null,
          deprecation: null,
          versions: versions.map((entry) => ({
            version: entry.version,
            published: entry.published,
            integrity: entry.integrity,
            ...(entry.dependencies === undefined ? {} : { dependencies: entry.dependencies }),
            yankedAt: entry.yankedAt,
          })),
        });
        return;
      }

      sendProblem(response, 404, `No route for ${pathname}`);
    })().catch((cause: unknown) => {
      if (signal.aborted) return;
      sendProblem(response, 500, `Registry harness failed: ${String(cause)}`);
    });
  });

  // IPv6 loopback isolates the journal from unrelated IPv4 service probes.
  const { url, close } = await startHttpFixture(server, "::1");
  return {
    url,
    publishes,
    requests,
    requestStarts,
    metadataRequests,
    metadataPurposes,
    presentedRefreshTokens,
    tokenExchanges,
    failNextIndex: (pluralAndName) => void pendingIndexFailures.add(pluralAndName),
    copyVersion: (owner, plural, name, sourceVersion, targetVersion) => {
      const extensionKey = key(owner, plural, name);
      const versions = extensions.get(extensionKey) ?? [];
      const source = versions.find((entry) => entry.version === sourceVersion);
      if (source === undefined) throw new Error(`No source version ${sourceVersion}`);
      const entries = unzipSync(source.archive);
      const type = TYPE_BY_PLURAL[plural];
      if (type === undefined) throw new Error(`Unknown extension type segment "${plural}"`);
      const manifestName = type === "mcp-server" ? "mcp.json" : `${type}.json`;
      const manifestBytes = entries[manifestName];
      if (manifestBytes === undefined) throw new Error(`No ${manifestName} in source archive`);
      const manifest: unknown = JSON.parse(new TextDecoder().decode(manifestBytes));
      if (!isRecord(manifest)) throw new Error(`Invalid ${manifestName} in source archive`);
      manifest["version"] = targetVersion;
      entries[manifestName] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
      const archive = Buffer.from(zipSync(entries));
      extensions.set(extensionKey, [
        ...versions,
        {
          ...source,
          version: targetVersion,
          integrity: sha512Integrity(archive),
          archive,
          published: now ?? "2026-01-02T00:00:00.000Z",
        },
      ]);
    },
    yank: (owner, plural, name, version) => {
      const extensionKey = key(owner, plural, name);
      const versions = extensions.get(extensionKey) ?? [];
      extensions.set(
        extensionKey,
        versions.map((entry) =>
          entry.version === version
            ? { ...entry, yankedAt: now ?? "2026-01-02T00:00:00.000Z" }
            : entry,
        ),
      );
    },
    nextHungPublish: () =>
      new Promise<string>((resolve) => {
        hangWaiters.push(resolve);
      }),
    nextHungArchive: () =>
      new Promise<string>((resolve) => {
        archiveHangWaiters.push(resolve);
      }),
    allowContent: (name) => {
      deniedContent.delete(name);
    },
    denyContent: (pluralAndName) => {
      deniedContent.add(pluralAndName);
    },
    resumeArchive: (pluralAndName) => {
      hangingArchives.delete(pluralAndName);
    },
    close: () => {
      lifetime.abort();
      return close();
    },
  };
};
