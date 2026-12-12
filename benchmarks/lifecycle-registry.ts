import * as Clock from "effect/Clock";
import * as FiberSet from "effect/FiberSet";
/** Loopback Registry backed by the deterministic file Registry fixture. */

import { httpFixture } from "@agentxm/client-e2e-utils/http-fixture";
import { fixtureFailure } from "./observability-contract.js";
import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import { createHash } from "node:crypto";
import * as Effect from "effect/Effect";
import * as Data from "effect/Data";
import * as Schema from "effect/Schema";
import {
  isExtensionTypePlural,
  toExtensionType,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions";
import { ResolutionRequestSchema } from "@agentxm/registry-protocol/unstable/registry/resolutions";

export interface RequestRecord {
  readonly startedAtMs: number;
  readonly finishedAtMs: number;
  readonly key: string;
  readonly status: number;
  readonly responseBytes: number;
  readonly archiveBody: boolean;
}

interface RequestMetrics {
  readonly requests: number;
  readonly uniqueKeys: number;
  readonly repeatedKeys: number;
  readonly retryAttempts: number;
  readonly archiveBodies: number;
  readonly archiveBytes: number;
  readonly peakActiveArchiveBodies: number;
  readonly byStatus: Readonly<Record<string, number>>;
}

export interface LifecycleRegistry {
  readonly url: string;
  readonly reset: (record: boolean) => void;
  readonly metrics: () => RequestMetrics | null;
  readonly timeline: () => ReadonlyArray<RequestRecord>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Only generated benchmark identities have a resolution or archive endpoint.
const FixtureResolutionRequestSchema = ResolutionRequestSchema.check(
  Schema.makeFilter(
    (request) =>
      request.items.every(
        ({ identity }) =>
          identity.owner === "@acme" && /^bench-(?:\d{3}|pack-[ab])$/u.test(identity.name),
      ) || "Identity is outside the benchmark fixture",
  ),
);

class ResolutionRequestFailed extends Data.TaggedError("ResolutionRequestFailed")<{
  readonly cause: unknown;
}> {}

const readResolutionRequest = (request: http.IncomingMessage) =>
  Effect.tryPromise({
    try: async () => {
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of request) {
        if (!Buffer.isBuffer(chunk)) throw new Error("Invalid request body chunk.");
        bytes += chunk.byteLength;
        if (bytes > 256 * 1024) throw new Error("Benchmark resolution request is too large.");
        chunks.push(chunk);
      }
      return Schema.decodeUnknownSync(Schema.fromJsonString(FixtureResolutionRequestSchema))(
        Buffer.concat(chunks).toString("utf8"),
      );
    },
    catch: (cause) => new ResolutionRequestFailed({ cause }),
  });

const indexBody = (file: string): unknown => {
  const parsed: unknown = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!isRecord(parsed) || !Array.isArray(parsed["versions"])) {
    throw new Error("Invalid benchmark Registry index.");
  }
  return {
    owner: parsed["owner"],
    type: parsed["type"],
    name: parsed["name"],
    publisherBindingId: parsed["publisherBindingId"],
    visibility: "public",
    archival: parsed["archival"],
    deprecation: parsed["deprecation"],
    versions: parsed["versions"],
  };
};

export const startLifecycleRegistry = Effect.fnUntraced(function* (
  fixtureRoot: string,
  archiveBodyDelayMs: number,
) {
  let current:
    | {
        records: RequestRecord[];
        active: number;
        peak: number;
      }
    | undefined;
  const clock = yield* Clock.Clock;
  const serve = yield* FiberSet.makeRuntime();
  const server = http.createServer((request, response) => {
    // A delayed response belongs to the interval in which its request arrived.
    const sample = current;
    const url = new URL(request.url ?? "/", "http://benchmark.test");
    const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const method = request.method ?? "UNKNOWN";
    const startedAtMs = performance.now();
    let requestKey = `${method} ${url.pathname}`;
    const finish = (status: number, bytes: number, archiveBody: boolean): void => {
      if (sample) {
        sample.records.push({
          startedAtMs,
          finishedAtMs: performance.now(),
          key: requestKey,
          status,
          responseBytes: bytes,
          archiveBody,
        });
      }
    };
    const send = (
      status: number,
      body: string | Buffer,
      contentType: string,
      archiveBody = false,
    ) => {
      const byteLength = Buffer.byteLength(body);
      const archive = archiveBody && method === "GET";
      if (archive && sample) {
        sample.active += 1;
        sample.peak = Math.max(sample.peak, sample.active);
        const release = () => {
          response.off("close", release);
          response.off("finish", release);
          sample.active -= 1;
        };
        response.once("close", release);
        response.once("finish", release);
      }
      response.once("finish", () => {
        finish(status, method === "HEAD" ? 0 : byteLength, archive);
      });
      response.writeHead(status, {
        "content-type": contentType,
        "content-length": String(byteLength),
        ...(archiveBody
          ? { "x-integrity": `sha512-${createHash("sha512").update(body).digest("base64")}` }
          : {}),
      });
      if (archiveBody && method === "GET" && archiveBodyDelayMs > 0) {
        response.flushHeaders();
        const timer = setTimeout(() => response.end(body), archiveBodyDelayMs);
        response.once("close", () => clearTimeout(timer));
      } else {
        response.end(method === "HEAD" ? undefined : body);
      }
    };
    const sendProblem = (status: number, title: string, code: string): void => {
      send(
        status,
        JSON.stringify({ type: "about:blank", title, status, detail: title, code }),
        "application/problem+json",
      );
    };
    if (method === "POST" && url.pathname === "/v1/resolutions") {
      serve(
        readResolutionRequest(request).pipe(
          Effect.flatMap((body) =>
            Effect.try({
              try: () => {
                // Different batches share a route, but are not duplicate requests.
                requestKey += ` ${JSON.stringify(body)}`;
                const now = clock.currentTimeMillisUnsafe();
                const observedAt = new Date(now).toISOString();
                const results = body.items.map((item) => {
                  const plural = toExtensionTypePlural(item.identity.type);
                  const indexPath = path.join(
                    fixtureRoot,
                    "extensions",
                    item.identity.owner,
                    plural,
                    item.identity.name,
                    "index.json",
                  );
                  if (!fs.existsSync(indexPath)) return { key: item.key, outcome: "unavailable" };
                  const index = indexBody(indexPath);
                  if (!isRecord(index) || !Array.isArray(index["versions"]))
                    throw new Error("Invalid fixture index.");
                  const publisherBindingId = index["publisherBindingId"];
                  if (
                    item.expectedPublisherBinding !== undefined &&
                    item.expectedPublisherBinding !== publisherBindingId
                  ) {
                    return { key: item.key, outcome: "binding-conflict", publisherBindingId };
                  }
                  if (body.purpose === "authorize-exact") {
                    if (!("accepted" in item)) throw new Error("Missing exact fixture identity");
                    const accepted = item.accepted;
                    const exact = index["versions"].find(
                      (version: unknown) =>
                        isRecord(version) && version["version"] === accepted.version,
                    );
                    if (!isRecord(exact))
                      return {
                        key: item.key,
                        outcome: "exact-conflict",
                        reason: "version-unavailable",
                      };
                    if (exact["integrity"] !== accepted.integrity)
                      return {
                        key: item.key,
                        outcome: "exact-conflict",
                        reason: "integrity-mismatch",
                      };
                    return {
                      key: item.key,
                      outcome: "allowed",
                      identity: item.identity,
                      publisherBindingId,
                      accepted,
                      yanked: exact["yankedAt"] !== undefined && exact["yankedAt"] !== null,
                      observedAt,
                    };
                  }
                  if (index["versions"].length > 100)
                    throw new Error("Benchmark fixture requires version pagination.");
                  const revision = createHash("sha256").update(JSON.stringify(index)).digest("hex");
                  const current = {
                    publisherBindingId,
                    visibility: "public",
                    archival: index["archival"],
                    deprecation: index["deprecation"],
                    revision,
                    observedAt,
                    validUntil: new Date(now + 30_000).toISOString(),
                  };
                  return "knownRevision" in item && item.knownRevision === revision
                    ? { key: item.key, outcome: "unchanged", ...current }
                    : {
                        key: item.key,
                        outcome: "metadata",
                        page: { ...current, versions: index["versions"], continuation: null },
                      };
                });
                response.setHeader("cache-control", "private, no-store");
                send(
                  200,
                  JSON.stringify({
                    schemaVersion: 2,
                    purpose: body.purpose,
                    ...(body.purpose === "select" ? { selectionPolicyVersion: "1" } : {}),
                    observedAt,
                    results: results.reverse(),
                  }),
                  "application/json",
                );
              },
              catch: (cause) => new ResolutionRequestFailed({ cause }),
            }),
          ),
          Effect.catch(() =>
            Effect.sync(() => sendProblem(500, "Fixture failure", "fixture_failure")),
          ),
        ),
      );
      return;
    }
    if (method !== "GET" && method !== "HEAD") {
      sendProblem(405, "Method not allowed", "method_not_allowed");
      return;
    }
    if (segments.length < 5 || segments[0] !== "v1" || segments[1] !== "extensions") {
      sendProblem(404, "Not found", "not_found");
      return;
    }
    const owner = segments[2];
    const plural = segments[3];
    const name = segments[4];
    if (
      owner !== "@acme" ||
      !isExtensionTypePlural(plural) ||
      name === undefined ||
      !/^bench-(?:\d{3}|pack-[ab])$/.test(name)
    ) {
      sendProblem(404, "Not found", "not_found");
      return;
    }
    const directory = path.join(fixtureRoot, "extensions", owner, plural, name);
    const indexPath = path.join(directory, "index.json");
    if (!fs.existsSync(indexPath)) {
      sendProblem(404, "Not found", "not_found");
      return;
    }
    try {
      const index = indexBody(indexPath);
      if (segments.length === 5) {
        send(200, JSON.stringify(index), "application/json");
        return;
      }
      const version = segments[5];
      if (version === undefined || !/^\d+\.\d+\.\d+$/.test(version)) {
        sendProblem(404, "Not found", "not_found");
        return;
      }
      if (segments.length === 7 && segments[6] === "archive") {
        const archivePath = path.join(directory, `${version}.zip`);
        if (!fs.existsSync(archivePath)) {
          sendProblem(404, "Not found", "not_found");
          return;
        }
        send(200, fs.readFileSync(archivePath), "application/zip", true);
        return;
      }
      if (segments.length === 6 && isRecord(index) && Array.isArray(index["versions"])) {
        const selected = index["versions"].find(
          (entry: unknown) => isRecord(entry) && entry["version"] === version,
        );
        if (isRecord(selected)) {
          send(
            200,
            JSON.stringify({
              name,
              owner,
              type: toExtensionType(plural),
              version,
              published: selected["published"],
              publisherBindingId: index["publisherBindingId"],
              integrity: selected["integrity"],
              yankedAt: selected["yankedAt"],
            }),
            "application/json",
          );
          return;
        }
      }
      sendProblem(404, "Not found", "not_found");
    } catch {
      sendProblem(500, "Fixture failure", "fixture_failure");
    }
  });
  const url = yield* httpFixture(server, "::1").pipe(
    Effect.mapError((error) => fixtureFailure(error.message)),
  );
  return {
    url,
    reset: (record) => {
      current = record ? { records: [], active: 0, peak: 0 } : undefined;
    },
    timeline: () => current?.records.slice() ?? [],
    metrics: () => {
      if (!current) return null;
      const { records, peak } = current;
      const keys = new Set(records.map((record) => record.key));
      const latestStatuses = new Map<string, number>();
      let retryAttempts = 0;
      for (const record of records) {
        const key = record.key;
        const previous = latestStatuses.get(key);
        if (previous !== undefined && (previous === 408 || previous === 429 || previous >= 500)) {
          retryAttempts += 1;
        }
        latestStatuses.set(key, record.status);
      }
      return {
        requests: records.length,
        uniqueKeys: keys.size,
        repeatedKeys: records.length - keys.size,
        retryAttempts,
        archiveBodies: records.filter((record) => record.archiveBody).length,
        archiveBytes: records
          .filter((record) => record.archiveBody)
          .reduce((bytes, record) => bytes + record.responseBytes, 0),
        peakActiveArchiveBodies: peak,
        byStatus: Object.fromEntries(
          [...new Set(records.map((record) => record.status))].map((status) => [
            String(status),
            records.filter((record) => record.status === status).length,
          ]),
        ),
      };
    },
  } satisfies LifecycleRegistry;
});
