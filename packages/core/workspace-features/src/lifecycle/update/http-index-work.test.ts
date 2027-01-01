import * as fs from "node:fs";
import * as http from "node:http";
import * as path from "node:path";
import { zipSync } from "fflate";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { NetworkDisabled } from "@agentxm/host-primitives";
import { preapprovedPlanExecution } from "@agentxm/workspace-kernel/planning/testing";
import { makeAxmSkillCompatibilityPolicyLayer } from "@agentxm/cli-maintenance/official-skill/composition";
import {
  AxmSkillCandidateGateLive,
  RegistryResolutionPolicyLive,
} from "@agentxm/workspace-kernel/resolution/live";
import { SourceHostProvidersLive } from "@agentxm/workspace-kernel/sources/live";
import * as WorkspaceState from "@agentxm/workspace-kernel/workspace-state";
import {
  ArtifactHttpClient,
  SourceHostProviders,
  httpArtifactDigest,
  WELL_KNOWN_SCHEMA,
} from "@agentxm/workspace-kernel/sources";
import { deriveOperationOutcome, previewPlanExecution } from "@agentxm/workspace-kernel/operations";
import { applyInstall, installRequest } from "../../testing/install-world.js";
import { makeLifecycleFixture } from "../testing.js";
import { applyUpdate, configuredUpdateRequest, expectResolved } from "./test-helpers.js";
import { UpdateExtensions } from "./update-extensions.js";

const origin = "https://skills.example.test";
const index = `${origin}/.well-known/agent-skills/index.json`;
const encode = (text: string) => new TextEncoder().encode(text);
const skill = (name: string, text: string) => encode(`---\nname: ${name}\n---\n${text}\n`);

it.effect(
  "two accepted indexed Skills select offers once and read payloads only for changed identities",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const payload = new Map<string, Uint8Array>(
          ["review", "ship"].map(
            (name) => [`${origin}/${name}/SKILL.md`, skill(name, "Published guidance.")] as const,
          ),
        );
        const individual = [...payload.entries()].map(([url, bytes]) => ({
          name: url.split("/").at(-2),
          type: "skill-md",
          url,
          digest: httpArtifactDigest(bytes),
        }));
        let offers = individual;
        let legacy = false;
        const indexBytes = () =>
          encode(
            JSON.stringify(
              legacy
                ? { skills: offers.map(({ name }) => ({ name, files: ["SKILL.md"] })) }
                : { $schema: WELL_KNOWN_SCHEMA, skills: offers },
            ),
          );
        const traffic: Array<{ url: string; bytes: number }> = [];
        let status = 200;
        const server = yield* Effect.acquireRelease(
          Effect.promise(
            () =>
              new Promise<http.Server>((resolve, reject) => {
                const server = http.createServer((request, response) => {
                  const url = new URL(request.url ?? "/", origin).href;
                  const responseStatus =
                    request.headers["x-test-reader"] === "denied" ? 403 : status;
                  const bytes =
                    url === index
                      ? responseStatus === 200
                        ? indexBytes()
                        : undefined
                      : payload.get(url);
                  traffic.push({ url, bytes: bytes?.byteLength ?? 0 });
                  if (status === 0) {
                    request.destroy();
                    return;
                  }
                  response.writeHead(
                    bytes === undefined ? (url === index ? responseStatus : 404) : 200,
                    { Connection: "close" },
                  );
                  response.end(bytes);
                });
                server.once("error", reject);
                // Isolate the exact traffic journal from unrelated IPv4 service probes.
                server.listen(0, "::1", () => resolve(server));
              }),
          ),
          (server) => Effect.promise(() => new Promise<void>((done) => server.close(() => done()))),
        );
        const local = server.address();
        if (local === null || typeof local === "string")
          throw new Error("HTTP publisher fixture was not listening");
        const client = (yield* HttpClient.HttpClient).pipe(
          HttpClient.mapRequestEffect((request) =>
            Effect.map(NetworkDisabled, (offline) =>
              offline ? HttpClientRequest.setHeader(request, "x-test-reader", "denied") : request,
            ),
          ),
          HttpClient.mapRequest((request) => {
            const url = new URL(request.url);
            if (url.origin !== origin) throw new Error("Unexpected HTTP publisher");
            return HttpClientRequest.setUrl(
              request,
              `http://[::1]:${local.port}${url.pathname}${url.search}`,
            );
          }),
        );
        const publisherWorkspace = Effect.acquireRelease(
          Effect.sync(() =>
            makeLifecycleFixture({
              sources: "live",
              settings: { agents: ["claude-code"] },
              httpClient: Layer.succeed(HttpClient.HttpClient, client),
            }),
          ),
          (fixture) => Effect.sync(() => fixture.cleanup()),
        );
        const prepare = UpdateExtensions.prepare(configuredUpdateRequest({ type: "skill" }));
        const installBoth = Effect.gen(function* () {
          for (const name of ["review", "ship"]) {
            yield* applyInstall(
              installRequest({
                type: "skill",
                names: [name],
                subject: { kind: "source", source: `${index}#skill=${name}` },
              }),
            );
          }
        });
        const apply = WorkspaceState.withPreparationResources(
          applyUpdate(configuredUpdateRequest({ type: "skill" })),
        );

        const shared = yield* publisherWorkspace;
        yield* shared.provide(
          Effect.gen(function* () {
            // A shared artifact is acquired once, but each entry still selects its own component.
            const archiveUrl = `${origin}/both.zip`;
            const files = {
              "review/SKILL.md": skill("review", "Review changes."),
              "ship/SKILL.md": skill("ship", "Ship changes."),
            };
            const publish = (body: typeof files) => {
              const archive = zipSync(body, { mtime: new Date(2000, 0, 1) });
              payload.set(archiveUrl, archive);
              offers = individual.map(({ name }) => ({
                name,
                type: "archive",
                url: archiveUrl,
                digest: httpArtifactDigest(archive),
              }));
              return archive;
            };
            publish({ ...files, "review/SKILL.md": skill("review", "Original.") });
            yield* installBoth;
            const archive = publish(files);
            traffic.length = 0;
            expect(expectResolved(yield* apply).units.map(({ state }) => state)).toEqual([
              "committed",
              "committed",
            ]);
            expect(traffic).toEqual([
              { url: index, bytes: indexBytes().byteLength },
              { url: archiveUrl, bytes: archive.byteLength },
            ]);
            for (const [relative, bytes] of Object.entries(files)) {
              expect(fs.readFileSync(path.join(shared.root, ".claude/skills", relative))).toEqual(
                Buffer.from(bytes),
              );
            }
            traffic.length = 0;
            yield* prepare;
            expect(traffic).toEqual([{ url: index, bytes: indexBytes().byteLength }]);
          }),
        );
        offers = individual;
        const workspace = yield* publisherWorkspace;
        yield* workspace.provide(
          Effect.gen(function* () {
            yield* installBoth;
            traffic.length = 0;
            // An exact selection must not fetch or depend on an unrelated entry.
            offers.push({
              name: "unselected",
              type: "skill-md",
              url: `${origin}/unavailable/SKILL.md`,
              digest: httpArtifactDigest(skill("unselected", "Missing")),
            });
            const current = yield* prepare;
            if (current.outcome !== "planned") throw new Error(current.outcome);
            const preparedTraffic = [...traffic];
            const applied = yield* UpdateExtensions.previewOrApply(
              current,
              preapprovedPlanExecution,
            );
            expect(deriveOperationOutcome(applied.operationResult)).toBe("no-op");
            expect(traffic).toEqual(preparedTraffic);
            expect(preparedTraffic).toEqual([{ url: index, bytes: indexBytes().byteLength }]);

            // Reader identity is part of the provider binding even under the same workspace operation.
            const deniedProvider = Layer.fresh(SourceHostProvidersLive).pipe(
              Layer.provide(
                Layer.mergeAll(
                  Layer.succeed(
                    ArtifactHttpClient,
                    client.pipe(
                      HttpClient.mapRequest(HttpClientRequest.setHeader("x-test-reader", "denied")),
                    ),
                  ),
                  Layer.provide(
                    AxmSkillCandidateGateLive,
                    makeAxmSkillCompatibilityPolicyLayer("0.0.0-fixture"),
                  ),
                  RegistryResolutionPolicyLive,
                ),
              ),
            );
            const selectAbsent = Effect.flatMap(SourceHostProviders, (providers) =>
              providers.find(
                { type: "http", kind: "index", url: new URL(index), entry: "absent" },
                { type: "skill", names: [], owner: Option.none(), versionRange: Option.none() },
              ),
            );
            traffic.length = 0;
            yield* WorkspaceState.workspaceQuery(
              Effect.gen(function* () {
                expect(yield* selectAbsent).toEqual([]);
                const refused = yield* selectAbsent.pipe(
                  Effect.provide(deniedProvider),
                  Effect.result,
                );
                expect(traffic).toEqual([
                  { url: index, bytes: indexBytes().byteLength },
                  { url: index, bytes: 0 },
                ]);
                expect(refused).toMatchObject({
                  _tag: "Failure",
                  failure: { _tag: "SourceNotResolvable", category: "network" },
                });
                expect(yield* selectAbsent).toEqual([]);
                const offline = yield* selectAbsent.pipe(
                  Effect.provideService(NetworkDisabled, true),
                  Effect.result,
                );
                expect(offline._tag).toBe("Failure");
              }),
            );
            expect(traffic).toEqual([
              { url: index, bytes: indexBytes().byteLength },
              { url: index, bytes: 0 },
              { url: index, bytes: 0 },
            ]);

            const selected = yield* prepare;
            if (selected.outcome !== "planned") throw new Error(selected.outcome);
            const active = path.join(workspace.root, ".claude/skills/review");
            const canonical = fs.realpathSync(active);
            fs.appendFileSync(path.join(canonical, "SKILL.md"), "\nLocal change.\n");
            traffic.length = 0;
            const unchanged = yield* UpdateExtensions.previewOrApply(
              selected,
              preapprovedPlanExecution,
            );
            expect(unchanged.operationResult.units.map((unit) => unit.state)).toEqual([
              "unchanged",
              "unchanged",
            ]);
            expect(fs.readFileSync(path.join(canonical, "SKILL.md"), "utf8")).toContain(
              "Local change.",
            );
            expect(traffic).toEqual([]);

            const review = `${origin}/review/SKILL.md`;
            const original = payload.get(review);
            if (original === undefined) throw new Error("Missing fixture payload");
            yield* prepare;
            expect(traffic).toEqual([{ url: index, bytes: indexBytes().byteLength }]);
            fs.unlinkSync(path.join(canonical, "SKILL.md"));
            traffic.length = 0;
            yield* prepare;
            expect(traffic).toEqual([{ url: index, bytes: indexBytes().byteLength }]);
            fs.writeFileSync(path.join(canonical, "SKILL.md"), original);

            const changed = offers[0];
            if (changed === undefined) throw new Error("Missing fixture offer");
            const moved = `${origin}/relocated/SKILL.md`;
            changed.url = moved;
            payload.set(moved, original);
            traffic.length = 0;
            yield* prepare;
            expect(traffic.filter(({ url }) => url === moved)).toEqual([
              { url: moved, bytes: original.byteLength },
            ]);

            const updated = skill("review", "Different guidance.");
            changed.url = review;
            changed.digest = httpArtifactDigest(updated);
            payload.set(review, updated);
            traffic.length = 0;
            yield* prepare;
            expect(traffic).toEqual([
              { url: index, bytes: indexBytes().byteLength },
              { url: review, bytes: updated.byteLength },
            ]);

            changed.type = "archive";
            changed.digest = httpArtifactDigest(original);
            payload.set(review, original);
            traffic.length = 0;
            const otherFormat = yield* prepare;
            if (otherFormat.outcome !== "planned") throw new Error(otherFormat.outcome);
            const formatResult = yield* UpdateExtensions.previewOrApply(
              otherFormat,
              preapprovedPlanExecution,
            );
            expect(formatResult.operationResult.units).toContainEqual(
              expect.objectContaining({
                state: "failed",
                message: expect.stringMatching(/resolve configured skill/i),
              }),
            );
            expect(traffic.filter(({ url }) => url === review)).toEqual([
              { url: review, bytes: original.byteLength },
            ]);

            changed.type = "skill-md";
            changed.url = "https://reader@skills.example.test/review/SKILL.md";
            traffic.length = 0;
            const privateLocator = yield* prepare;
            if (privateLocator.outcome !== "planned") throw new Error(privateLocator.outcome);
            const privateResult = yield* UpdateExtensions.previewOrApply(
              privateLocator,
              preapprovedPlanExecution,
            );
            expect(privateResult.operationResult.units).toContainEqual(
              expect.objectContaining({
                state: "failed",
                message: expect.stringMatching(/resolve configured skill/i),
              }),
            );
            expect(traffic).toEqual([{ url: index, bytes: indexBytes().byteLength }]);

            changed.url = review;
            changed.digest = httpArtifactDigest(updated);
            payload.set(review, updated);
            traffic.length = 0;
            expect(expectResolved(yield* apply).units.map(({ state }) => state)).toEqual([
              "committed",
              "unchanged",
            ]);
            expect(traffic).toEqual([
              { url: index, bytes: indexBytes().byteLength },
              { url: review, bytes: updated.byteLength },
            ]);
            expect(fs.readFileSync(path.join(active, "SKILL.md"))).toEqual(Buffer.from(updated));

            legacy = true;
            const legacyFiles = ["review", "ship"].map((name) => {
              const url = new URL(`${name}/SKILL.md`, index).href;
              const bytes = skill(name, "Published guidance.");
              payload.set(url, bytes);
              return { url, bytes: bytes.byteLength };
            });
            traffic.length = 0;
            yield* prepare;
            expect(traffic).toEqual(
              expect.arrayContaining([
                { url: index, bytes: indexBytes().byteLength },
                ...legacyFiles,
              ]),
            );
            expect(traffic).toHaveLength(3);

            for (const failure of [403, 0]) {
              status = failure;
              traffic.length = 0;
              const denied = yield* prepare;
              if (denied.outcome !== "planned") throw new Error(denied.outcome);
              const preview = yield* UpdateExtensions.previewOrApply(denied, previewPlanExecution);
              const result = yield* UpdateExtensions.previewOrApply(
                denied,
                preapprovedPlanExecution,
              );
              expect(result.operationResult.units).toHaveLength(2);
              expect(preview.operationResult.units).toEqual(result.operationResult.units);
              expect(result.operationResult.units.every(({ state }) => state === "failed")).toBe(
                true,
              );
              expect(result.operationResult.units[0]?.message).toMatch(/resolve configured skill/i);
              expect(traffic).toEqual([{ url: index, bytes: 0 }]);
            }
          }),
        );
      }),
    ).pipe(Effect.provide(Layer.merge(NodeServices.layer, FetchHttpClient.layer))),
);
