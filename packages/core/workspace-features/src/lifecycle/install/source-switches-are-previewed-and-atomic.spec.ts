import { gitPackagePath } from "../../testing/install-world.js";
import * as fs from "node:fs";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as PlatformError from "effect/PlatformError";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { defineSpecification } from "@agentxm/specification-metadata";
import {
  SourceHostProviders,
  httpArtifactDigest,
  WELL_KNOWN_SCHEMA,
} from "@agentxm/workspace-kernel/sources";
import type { PlanExecution } from "@agentxm/workspace-kernel/operations";
import { interactiveOnlyPlanExecution } from "@agentxm/workspace-kernel/planning/testing";

import { serveGitPackages } from "./test-helpers.js";
import { makeLifecycleFixture } from "../testing.js";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import { InstallExtensions, type InstallExtensionsRequest } from "../index.js";
import { installRequest, previewInstall } from "../../testing/install-world.js";

export const specification = defineSpecification({
  requirement: "cli/install/source-switches-are-previewed-and-atomic",
  title: "Installing an accepted identity from another authority is an approved source switch",
  statement:
    "When install resolves an accepted identity from another source authority, including a different HTTP index, it shall preview content equivalence at the published archive boundary, dependency and projection effects and Registry guarantees gained or lost, refuse comparison without original inherited file-selection context, refuse replacement of locally modified content, require interactive approval before atomically switching in either direction, preserve desired-state fields and restore the prior package, projections, settings and lock on publication failure.",
  class: "functional",
  role: "experience",
  goals: ["trustworthy-distribution", "workspace-intent-fidelity", "safe-repetition"],
  boundaryRationale:
    "Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.",
  boundary: "platform",
  methods: ["example", "state-transition"],
  derivedFrom: [
    "cli/install/preview-is-pure",
    "cli/publisher-changes-require-interactive-approval",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const NAME = "review";
const FQN = `@acme/skills/${NAME}`;
const BODY = "Review source changes.";
const PUBLISH_EXCLUDE = ["draft.txt"];
const execution: PlanExecution = interactiveOnlyPlanExecution({
  command: ["install"],
  arguments: [],
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const makeGitFixture = () =>
  serveGitPackages(NAME, (source) => {
    const packageRoot = path.join(source, "skill");
    fs.mkdirSync(path.join(packageRoot, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(packageRoot, "skill.json"),
      `${JSON.stringify(
        {
          owner: "@acme",
          type: "skill",
          name: NAME,
          version: "1.0.0",
          description: `The ${NAME} skill.`,
          publish: { exclude: PUBLISH_EXCLUDE },
        },
        null,
        2,
      )}\n`,
    );
    fs.writeFileSync(
      path.join(packageRoot, "src", "SKILL.md"),
      `---\nname: "${NAME}"\ndescription: "The ${NAME} skill."\n---\n\n# ${NAME}\n\n${BODY}\n`,
    );
    fs.writeFileSync(path.join(packageRoot, "draft.txt"), "Not part of the published archive.\n");
    fs.mkdirSync(path.join(packageRoot, "evals"));
    fs.writeFileSync(path.join(packageRoot, "evals", "case.json"), "{}\n");
    fs.writeFileSync(path.join(source, ".gitignore"), "/skill/evals/\n");
  });

const resolveInstall = (request: InstallExtensionsRequest) =>
  Effect.gen(function* () {
    const candidate = yield* InstallExtensions.prepare(request);
    const result = yield* InstallExtensions.previewOrApply(candidate, execution);
    if (result.operationResult.units.every((unit) => unit.state !== "committed")) {
      expect(result.installedSkills).toEqual([]);
    }
    return result.operationResult;
  });

describe("install source switches", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("previews and atomically switches a direct skill between HTTP indexes", () =>
    Effect.gen(function* () {
      const origin = "https://skills.example.test";
      const legacy = origin + "/.well-known/skills/index.json";
      const modern = origin + "/.well-known/agent-skills/index.json";
      const document = (text: string) =>
        new TextEncoder().encode(`---\nname: review\n---\n${text}\n`);
      const next = document("New instructions.");
      const replies = new Map<string, string | Uint8Array<ArrayBuffer>>([
        [legacy, JSON.stringify({ skills: [{ name: NAME, files: ["SKILL.md"] }] })],
        [origin + "/.well-known/skills/review/SKILL.md", document("Old instructions.")],
        [
          modern,
          JSON.stringify({
            $schema: WELL_KNOWN_SCHEMA,
            skills: [
              {
                name: NAME,
                type: "skill-md",
                url: "/review/SKILL.md",
                digest: httpArtifactDigest(next),
              },
            ],
          }),
        ],
        [origin + "/review/SKILL.md", next],
      ]);
      const client = HttpClient.make((request) =>
        Effect.sync(() => {
          const body = replies.get(request.url);
          if (!body) throw new Error(`Unexpected request ${request.url}`);
          return HttpClientResponse.fromWeb(request, new Response(body));
        }),
      );
      const workspace = makeLifecycleFixture({
        sources: "live",
        confirmation: { available: true, answer: "approved" },
        settings: { agents: ["claude-code"] },
        httpClient: Layer.succeed(HttpClient.HttpClient, client),
      });
      cleanups.push(workspace.cleanup);
      const fromIndex = (index: string) =>
        installRequest({
          type: "skill",
          subject: { kind: "source", source: index + "#skill=review" },
          names: [NAME],
        });
      const switchRequest = fromIndex(modern);
      const filesystem = yield* FileSystem.FileSystem;
      let rejectNextLock = false;
      const failOnce = {
        ...filesystem,
        rename: (from: string, to: string) =>
          Effect.suspend(() => {
            if (rejectNextLock && to === path.join(workspace.root, "axm.lock")) {
              rejectNextLock = false;
              return Effect.fail(
                PlatformError.systemError({
                  _tag: "Unknown",
                  module: "FileSystem",
                  method: "rename",
                  cause: { code: "EIO" },
                }),
              );
            }
            return filesystem.rename(from, to);
          }),
      } satisfies FileSystem.FileSystem;
      yield* workspace
        .provide(
          Effect.gen(function* () {
            const initial = yield* resolveInstall(fromIndex(legacy));
            expect(initial.units[0]?.state).toBe("committed");
            const before = workspace.snapshot();
            const preview = yield* previewInstall(switchRequest);
            expect(preview.units[0]?.artifact?.sourceSwitch).toMatchObject({
              content: "changed",
              before: { locator: legacy + "#skill=review" },
              after: { locator: modern + "#skill=review" },
            });
            expect(preview.riskConditions).toContainEqual(
              expect.objectContaining({
                id: "source-authority-change",
                consent: "interactive-only",
              }),
            );
            expect(workspace.snapshot()).toEqual(before);

            const active = path.join(workspace.root, ".claude/skills/review/SKILL.md");
            const original = fs.readFileSync(active);
            fs.appendFileSync(active, "Personal notes.");
            const edited = workspace.snapshot();
            expect((yield* previewInstall(switchRequest)).blocking?.class).toBe(
              "precondition-unmet",
            );
            expect(workspace.snapshot()).toEqual(edited);
            fs.writeFileSync(active, original);

            rejectNextLock = true;
            const failed = yield* resolveInstall(switchRequest);
            expect(rejectNextLock).toBe(false);
            expect(failed.recovery).toBeUndefined();
            expect(failed.units[0]?.state).toBe("failed");
            expect(workspace.snapshot()).toEqual(before);

            const approved = yield* resolveInstall(switchRequest);
            expect(approved.units[0]?.state).toBe("committed");
            expect(workspace.interactionState().confirmApplyChangesCalls).toHaveLength(2);
            expect(workspace.readFile("axm.json")).toContain(modern + "#skill=review");
            expect(workspace.readFile("axm.lock")).toContain(modern);
            expect(workspace.readFile("axm.lock")).not.toContain(legacy);
            expect(fs.readFileSync(active)).toEqual(Buffer.from(next));
          }),
        )
        .pipe(Effect.provideService(FileSystem.FileSystem, failOnce));
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  it.effect(
    "switches Git to Registry and back with explicit evidence and preserved intent",
    () =>
      Effect.gen(function* () {
        const git = yield* makeGitFixture();
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        registry.writeSkill(NAME, [
          { version: "1.0.0", body: BODY, publishExclude: PUBLISH_EXCLUDE },
        ]);
        const workspace = makeLifecycleFixture({
          sources: "live",
          confirmation: { available: true, answer: "approved" },
          settings: {
            owner: "@acme",
            agents: ["claude-code"],
            defaultRegistry: "test",
            sources: [registry.source],
          },
        });
        cleanups.push(workspace.cleanup);

        yield* workspace.provide(
          Effect.gen(function* () {
            const initial = yield* resolveInstall(
              installRequest({ type: "skill", subject: { kind: "source", source: git.url } }),
            );
            if (!initial.units.every((unit) => unit.state === "committed")) {
              throw new Error(`Initial Git install did not commit: ${JSON.stringify(initial)}`);
            }
            const configured: unknown = JSON.parse(workspace.readFile("axm.json"));
            if (!isRecord(configured) || !isRecord(configured["skills"])) {
              throw new Error(`Expected configured skills in ${workspace.readFile("axm.json")}`);
            }
            const current = configured["skills"][NAME];
            if (typeof current !== "string" && !isRecord(current)) {
              throw new Error("Expected configured review skill");
            }
            const currentEntry = typeof current === "string" ? { source: current } : current;
            const updated = {
              ...configured,
              skills: {
                ...configured["skills"],
                [NAME]: {
                  ...currentEntry,
                  enabled: false,
                  distribute: false,
                },
              },
            };
            workspace.writeFile("axm.json", `${JSON.stringify(updated, null, 2)}\n`);

            const toRegistry = installRequest({
              type: "skill",
              subject: { kind: "source", source: FQN },
            });
            const preview = yield* previewInstall(toRegistry);
            const evidence = preview.units.flatMap((unit) =>
              unit.artifact?.sourceSwitch === undefined ? [] : [unit.artifact.sourceSwitch],
            )[0];
            expect(preview.riskConditions).toEqual(
              expect.arrayContaining([
                expect.objectContaining({
                  id: "source-authority-change",
                  level: "confirmable",
                  consent: "interactive-only",
                }),
              ]),
            );
            expect(evidence).toMatchObject({
              before: { family: "git" },
              after: { family: "registry", resolution: "version 1.0.0" },
              content: "equivalent",
              dependencies: { effect: "not-applicable" },
              managedOutputs: { effect: "reconcile" },
              guarantees: {
                gained: expect.arrayContaining(["publisher epoch", "yank filtering"]),
                lost: [],
              },
            });

            const appliedRegistry = yield* resolveInstall(toRegistry);
            expect(appliedRegistry.units.every((unit) => unit.state === "committed")).toBe(true);
            expect(workspace.readFile("axm.lock")).toContain("{ registry = ");
            expect(workspace.readFile("axm.json")).toContain('"enabled": false');
            expect(workspace.readFile("axm.json")).toContain('"distribute": false');

            const toGit = installRequest({
              type: "skill",
              subject: { kind: "source", source: git.url },
            });
            const reverted = yield* resolveInstall(toGit);
            const reverseEvidence = reverted.units.flatMap((unit) =>
              unit.artifact?.sourceSwitch === undefined ? [] : [unit.artifact.sourceSwitch],
            )[0];
            expect(reverseEvidence).toMatchObject({
              before: { family: "registry" },
              after: { family: "git" },
              content: "equivalent",
              guarantees: {
                gained: [],
                lost: expect.arrayContaining(["publisher epoch", "yank filtering"]),
              },
            });
            expect(workspace.readFile("axm.lock")).toContain("{ git = ");
            expect(workspace.readFile("axm.json")).toContain('"enabled": false');
            expect(workspace.readFile("axm.json")).toContain('"distribute": false');
          }),
        );
      }).pipe(Effect.provide(NodeServices.layer)),
    { timeout: 30_000 }, // Real Git acquisitions recover both source policy and payload for each switch.
  );

  it.effect(
    "refuses comparison when original ignore context was not retained",
    () =>
      Effect.gen(function* () {
        const git = yield* makeGitFixture();
        const registry = makeFileRegistry();
        cleanups.push(registry.cleanup);
        registry.writeSkill(NAME, [
          { version: "1.0.0", body: BODY, publishExclude: PUBLISH_EXCLUDE },
        ]);
        const workspace = makeLifecycleFixture({
          sources: "live",
          confirmation: { available: true, answer: "approved" },
          settings: {
            owner: "@acme",
            agents: ["claude-code"],
            defaultRegistry: "test",
            sources: [registry.source],
          },
        });
        cleanups.push(workspace.cleanup);
        yield* workspace.provide(
          Effect.gen(function* () {
            const initial = yield* resolveInstall(
              installRequest({ type: "skill", subject: { kind: "source", source: git.url } }),
            );
            expect(initial.units.every((unit) => unit.state === "committed")).toBe(true);
            workspace.writeFile(".gitignore", "**\n");
            const before = workspace.snapshot();
            const providers = yield* SourceHostProviders;
            const failure = yield* previewInstall(
              installRequest({ type: "skill", subject: { kind: "source", source: FQN } }),
            ).pipe(
              Effect.provideService(SourceHostProviders, {
                ...providers,
                fetch: (ref) =>
                  providers.fetch(ref).pipe(
                    Effect.map((files) => ({
                      directory: files.directory,
                      ...(files.packageDirectory === undefined
                        ? {}
                        : { packageDirectory: files.packageDirectory }),
                      ...(files.componentPath === undefined
                        ? {}
                        : { componentPath: files.componentPath }),
                    })),
                  ),
              }),
              Effect.flip,
            );
            expect(failure).toMatchObject({
              detail: expect.stringContaining("Distribution context unavailable"),
            });
            expect(workspace.snapshot()).toEqual(before);
          }),
        );
      }).pipe(Effect.provide(NodeServices.layer)),
    { timeout: 30_000 },
  );

  it.effect("refuses a source switch over locally modified acquired content", () =>
    Effect.gen(function* () {
      const git = yield* makeGitFixture();
      const registry = makeFileRegistry();
      cleanups.push(registry.cleanup);
      registry.writeSkill(NAME, [
        { version: "1.0.0", body: BODY, publishExclude: PUBLISH_EXCLUDE },
      ]);
      const workspace = makeLifecycleFixture({
        sources: "live",
        confirmation: { available: true, answer: "approved" },
        settings: {
          owner: "@acme",
          agents: ["claude-code"],
          defaultRegistry: "test",
          sources: [registry.source],
        },
      });
      cleanups.push(workspace.cleanup);

      yield* workspace.provide(
        Effect.gen(function* () {
          const initial = yield* resolveInstall(
            installRequest({ type: "skill", subject: { kind: "source", source: git.url } }),
          );
          if (!initial.units.every((unit) => unit.state === "committed")) {
            throw new Error(`Initial Git install did not commit: ${JSON.stringify(initial)}`);
          }
          workspace.writeFile(
            `${gitPackagePath(git.url, "skill")}/src/SKILL.md`,
            "locally modified\n",
          );
          const before = workspace.snapshot();
          const preview = yield* previewInstall(
            installRequest({ type: "skill", subject: { kind: "source", source: FQN } }),
          );

          expect(preview.blocking).toMatchObject({ class: "precondition-unmet" });
          expect(preview.riskConditions).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: `skill:${NAME}`,
                level: "blocked",
                errorCode: "conflict",
                detail: expect.stringContaining("move it aside before running axm sync"),
              }),
            ]),
          );
          expect(workspace.snapshot()).toEqual(before);
        }),
      );
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
