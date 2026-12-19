import * as fs from "node:fs";
import { gzipSync } from "node:zlib";
import { zipSync } from "fflate";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import {
  httpArtifactDigest,
  SourceHostProviders,
  WELL_KNOWN_SCHEMA,
} from "@agentxm/workspace-kernel/sources";
import {
  LockfileReader,
  withPreparationResources,
} from "@agentxm/workspace-kernel/workspace-state";
import { applyInstall, installRequest } from "../../../testing/install-world.js";
import { makeLifecycleFixture } from "../../testing.js";
import { UninstallExtensions } from "../../index.js";
import { applySync } from "../../../testing/sync-fixture.js";
import {
  applyUpdate,
  configuredUpdateRequest,
  expectResolved,
  previewUpdate,
} from "../../update/test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/skills/install/http-skills-retain-accepted-artifacts",
  title: "HTTP skills retain accepted bytes through their lifecycle",
  statement:
    "AXM shall reuse accepted HTTP skill references only for matching sources, entries, bindings, artifact URLs, kinds and digests, download each required artifact once per candidate, recognize verified gzip tar bytes even when labelled application/x-tar, preserve payloads and record their digests separately from tree integrity, restore and reinstall from the lock without consulting an index or accepting changed bytes, advance accepted content including supporting files only through explicit update, and withdraw owned native artifacts and accepted resolution on uninstall.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption", "trustworthy-distribution", "safe-repetition"],
  boundaryRationale:
    "Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.",
  boundary: "platform",
  methods: ["example", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const document = (version: string) =>
  new TextEncoder().encode(`---\r\nname: review\r\nfuture: untouched\r\n---\r\n# ${version}\r\n`);

describe("HTTP skill lifecycle", () => {
  it.effect(
    "limits publisher discovery to the requested entry and permits only bare-origin 404 fallback",
    () =>
      Effect.gen(function* () {
        const origin = "https://publisher.example.test";
        const modern = `${origin}/.well-known/agent-skills/index.json`;
        const legacy = `${origin}/.well-known/skills/index.json`;
        const artifact = `${origin}/review/SKILL.md`;
        const legacyArtifact = new URL("review/SKILL.md", legacy).href;
        const bytes = document("Original");
        const requests: string[] = [];
        let status = 200;
        let index = JSON.stringify({
          $schema: WELL_KNOWN_SCHEMA,
          skills: [
            {
              name: "other",
              type: "skill-md",
              url: "unrelated/SKILL.md",
              digest: httpArtifactDigest(bytes),
            },
            { name: "review", type: "skill-md", url: artifact, digest: httpArtifactDigest(bytes) },
          ],
        });
        const client = HttpClient.make((request, url) =>
          Effect.sync(() => {
            requests.push(url.href);
            const response =
              url.pathname === new URL(modern).pathname
                ? new Response(index, { status })
                : request.url === legacy
                  ? Response.json({ skills: [{ name: "review", files: ["SKILL.md"] }] })
                  : request.url === legacyArtifact
                    ? new Response(bytes)
                    : new Response(document("Changed"));
            return HttpClientResponse.fromWeb(request, response);
          }),
        );
        const workspace = yield* Effect.acquireRelease(
          Effect.sync(() =>
            makeLifecycleFixture({
              sources: "live",
              settings: { agents: ["claude-code"] },
              httpClient: Layer.succeed(HttpClient.HttpClient, client),
            }),
          ),
          (fixture) => Effect.sync(() => fixture.cleanup()),
        );
        const read = (url: string) =>
          workspace.provide(
            Effect.flatMap(SourceHostProviders, (providers) =>
              providers.find(
                { type: "http", kind: "index", url: new URL(url), entry: "review" },
                {
                  type: "skill",
                  names: ["review"],
                  owner: Option.none(),
                  versionRange: Option.none(),
                },
              ),
            ),
          );
        // A failed digest must never cause another reader or the legacy path to be tried.
        const mismatch = yield* read(origin).pipe(Effect.flip);
        expect(mismatch).toMatchObject({
          category: "validation",
          detail: expect.stringContaining("SHA-256"),
        });
        expect(requests.splice(0)).toEqual([modern, artifact]);
        index = "invalid";
        for (status of [200, 403, 500]) {
          yield* read(origin).pipe(Effect.flip);
          expect(requests.splice(0)).toEqual([modern]);
        }
        status = 404;
        yield* read(`${origin}/?channel=next`).pipe(Effect.flip);
        expect(requests.splice(0)).toEqual([`${modern}?channel=next`]);
        yield* read(modern).pipe(Effect.flip);
        expect(requests.splice(0)).toEqual([modern]);
        expect(yield* read(origin)).toMatchObject([
          { name: "review", snapshot: { format: "files" } },
        ]);
        expect(requests.splice(0)).toEqual([modern, legacy, legacyArtifact]);
        expect(yield* read(legacy)).toMatchObject([{ name: "review" }]);
        expect(requests).toEqual([legacy, legacyArtifact]);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  // Every distribution is installed and rematerialized from its accepted bytes,
  // including the changed-bytes refusal. Restore and both reinstall forms rotate
  // across distributions, each also reaching a discovery index; explicit update
  // and removal run once per discovery form (direct, both index versions, and
  // an archive).
  for (const [delivery, journey] of [
    ["direct", "reinstall-selected"],
    ["direct", "advance"],
    ["index-v02", "restore"],
    ["indexed-gzip", "restore"],
    ["index-v02", "advance"],
    ["index-v01", "reinstall-configured"],
    ["index-v01", "advance"],
    ["zip", "restore"],
    ["zip", "advance"],
    ["tar", "reinstall-selected"],
    ["tar.gz", "reinstall-configured"],
  ] as const) {
    it.effect(`${delivery}: ${journey}`, () =>
      Effect.gen(function* () {
        const indexedGzip = delivery === "indexed-gzip";
        const distribution = indexedGzip ? "tar.gz" : delivery;
        const archiveDistribution =
          distribution === "zip" || distribution === "tar" || distribution === "tar.gz";
        const artifactBytes = (version: "Original" | "Next"): Uint8Array => {
          if (distribution === "zip")
            return zipSync({
              "SKILL.md": document(version),
              "_assets/run.sh": [
                new TextEncoder().encode("#!/bin/sh\necho shared\n"),
                { os: 3, attrs: 0o100755 << 16 },
              ],
              "metadata.json": new TextEncoder().encode('{"upstream":true}\r\n'),
              "empty/": new Uint8Array(),
              run: [new TextEncoder().encode("_assets/run.sh"), { os: 3, attrs: 0o120777 << 16 }],
            });
          if (distribution === "tar" || distribution === "tar.gz") {
            // Fixed USTAR fixtures contain the same payload as the ZIP above.
            const tar = fs.readFileSync(
              new URL(`./__fixtures__/review-${version.toLowerCase()}.tar`, import.meta.url),
            );
            return distribution === "tar" ? tar : gzipSync(tar);
          }
          return document(version);
        };
        const original = artifactBytes("Original");
        const next = artifactBytes("Next");
        const origin = "https://skills.example.test";
        const artifact = archiveDistribution
          ? `${origin}/review.${distribution}`
          : `${origin}/review/SKILL.md`;
        const newerArtifact = archiveDistribution
          ? `${origin}/next.${distribution}`
          : `${origin}/next/SKILL.md`;
        const index = `${origin}/.well-known/${distribution === "index-v01" ? "skills" : "agent-skills"}/index.json`;
        const legacyArtifact = `${origin}/.well-known/skills/review/SKILL.md`;
        const source = indexedGzip
          ? origin
          : distribution === "direct" || archiveDistribution
            ? artifact
            : index;
        const guide = new URL("refs/guide.md", legacyArtifact).href;
        const responses = new Map<string, Uint8Array>([
          [artifact, original],
          [newerArtifact, next],
          [legacyArtifact, original],
          [guide, document("Original guide")],
        ]);
        const writeIndex = (url: string, bytes: Uint8Array) => {
          responses.set(
            index,
            new TextEncoder().encode(
              JSON.stringify(
                distribution === "index-v01"
                  ? { skills: [{ name: "review", files: ["SKILL.md", "refs/guide.md"] }] }
                  : {
                      $schema: WELL_KNOWN_SCHEMA,
                      skills: [
                        {
                          name: "review",
                          type: indexedGzip ? "archive" : "skill-md",
                          url,
                          digest: httpArtifactDigest(bytes),
                        },
                      ],
                    },
              ),
            ),
          );
        };
        writeIndex(artifact, original);
        const requests: string[] = [];
        const client = HttpClient.make((request) =>
          Effect.sync(() => {
            requests.push(request.url);
            const body = responses.get(request.url);
            return HttpClientResponse.fromWeb(
              request,
              body === undefined
                ? new Response(null, { status: 404 })
                : new Response(
                    body,
                    indexedGzip && request.url === artifact
                      ? { headers: { "Content-Type": "application/x-tar" } }
                      : {},
                  ),
            );
          }),
        );
        const workspace = yield* Effect.acquireRelease(
          Effect.sync(() =>
            makeLifecycleFixture({
              sources: "live",
              settings: { agents: ["claude-code"] },
              httpClient: Layer.succeed(HttpClient.HttpClient, client),
            }),
          ),
          (workspace) => Effect.sync(() => workspace.cleanup()),
        );
        yield* workspace.provide(
          applyInstall(
            installRequest({
              ...(journey === "restore" ? { type: "skill" as const } : {}),
              subject: { kind: "source", source },
            }),
          ).pipe(withPreparationResources),
        );
        if (indexedGzip) expect(requests).toEqual([index, artifact]);
        const active = path.join(workspace.root, ".claude/skills/review");
        const expectPayload = (version: "Original" | "Next") => {
          expect(fs.readFileSync(path.join(active, "SKILL.md"))).toEqual(
            Buffer.from(document(distribution === "index-v01" ? "Original" : version)),
          );
          if (distribution === "index-v01")
            expect(fs.readFileSync(path.join(active, "refs/guide.md"))).toEqual(
              Buffer.from(document(`${version} guide`)),
            );
          if (archiveDistribution) {
            expect(fs.readFileSync(path.join(active, "metadata.json"), "utf8")).toBe(
              '{"upstream":true}\r\n',
            );
            expect(fs.statSync(path.join(active, "_assets/run.sh")).mode & 0o111).toBe(0o111);
            expect(fs.readlinkSync(path.join(active, "run"))).toBe("_assets/run.sh");
            expect(fs.readdirSync(path.join(active, "empty"))).toEqual([]);
          }
        };
        expectPayload("Original");
        const accepted = yield* workspace.provide(
          Effect.flatMap(LockfileReader, (reader) => reader.entry("skill", "review")),
        );
        expect(Option.isSome(accepted)).toBe(true);
        if (Option.isNone(accepted)) return;
        expect(accepted.value.source.type).toBe("http");
        expect(accepted.value.resolved).toMatchObject(
          distribution === "index-v01"
            ? {
                format: "files",
                files: [
                  { path: "SKILL.md", digest: httpArtifactDigest(original) },
                  { path: "refs/guide.md", digest: httpArtifactDigest(document("Original guide")) },
                ],
              }
            : {
                format: archiveDistribution ? distribution : "skill-md",
                digest: httpArtifactDigest(original),
              },
        );
        const lockBytes = workspace.readFile("axm.lock");
        const canonical = fs.realpathSync(active);
        if (indexedGzip) {
          requests.length = 0;
          const result = expectResolved(
            yield* workspace.provide(previewUpdate(configuredUpdateRequest({ type: "skill" }))),
          );
          expect(result.units.map(({ proposal }) => proposal)).toEqual(["unchanged"]);
          expect(requests).toEqual([index]);
        }
        writeIndex(newerArtifact, next);
        const acceptedUrl = distribution === "index-v01" ? legacyArtifact : artifact;
        if (journey !== "advance") {
          fs.rmSync(canonical, { recursive: true });
          requests.length = 0;
          const sync = Effect.gen(function* () {
            if (journey.startsWith("reinstall")) {
              const result = yield* applyUpdate(
                configuredUpdateRequest({
                  type: "skill",
                  reinstall: true,
                  ...(journey === "reinstall-configured" ? {} : { nameFilters: ["review"] }),
                }),
              );
              expect(result._tag).toBe("Resolved");
              if (result._tag !== "Resolved") throw new Error("Expected a reinstall operation");
              const failed = result.operationResult.units.find((unit) => unit.state === "failed");
              if (failed !== undefined) return yield* Effect.fail(failed);
              return;
            }
            const restored = yield* applySync({
              target: Option.none(),
              types: ["skill"],
            });
            expect(restored._tag).toBe("Resolved");
          });
          yield* workspace.provide(sync);
          expectPayload("Original");
          expect(workspace.readFile("axm.lock")).toBe(lockBytes);
          expect(requests).not.toContain(index);
          responses.set(acceptedUrl, next);
          fs.rmSync(canonical, { recursive: true });
          yield* workspace.provide(sync).pipe(Effect.flip);
          expect(workspace.readFile("axm.lock")).toBe(lockBytes);
          expect(fs.existsSync(canonical)).toBe(false);
        } else {
          // Legacy inventories have no publisher digest. A change outside SKILL.md still matters.
          if (distribution === "index-v01") responses.set(guide, document("Next guide"));
          else responses.set(acceptedUrl, next);
          requests.length = 0;
          yield* workspace.provide(
            applyUpdate(configuredUpdateRequest({ type: "skill" })).pipe(withPreparationResources),
          );
          if (distribution === "index-v01")
            expect([...requests].sort()).toEqual([index, legacyArtifact, guide].sort());
          expectPayload("Next");
          yield* workspace.provide(
            Effect.gen(function* () {
              const candidate = yield* UninstallExtensions.prepare({
                type: Option.some("skill"),
                selector: "review",
              });
              return yield* UninstallExtensions.previewOrApply(candidate, preapprovedPlanExecution);
            }),
          );
          expect(fs.existsSync(active)).toBe(false);
          const removed = yield* workspace.provide(
            Effect.flatMap(LockfileReader, (reader) => reader.entry("skill", "review")),
          );
          expect(Option.isNone(removed)).toBe(true);
        }
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    );
  }
});
