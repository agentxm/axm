/**
 * A composite child plan is augmented as an execution candidate is: a foreign
 * native obstruction still becomes an error step, and an external execution
 * review stays bracketed by the child's own seal, so an edit during the review
 * is refused and the reviewed exposure reaches the composite's risk conditions.
 */
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import {
  decodeExtensionNameSync,
  decodeHandleSync,
} from "@agentxm/extension-model/unstable/extensions";
import type { HookExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/hook";
import { OfflineHttpClient, RegistryClientFactoryTest } from "@agentxm/registry-client/testing";

import type { NativeLocationOutcome } from "../../locations/index.js";
import { NativePlatformTest } from "../../locations/testing.js";
import type { AgentOutputOperation, Plan, ReadyJobStep } from "../../operations/index.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { SourceHostProvidersTest } from "../../sources/testing.js";
import { AgentOutputStatusProvider, workspaceQuery } from "../../workspace-state/index.js";
import { WorkspaceStateLive } from "../../workspace-state/live.js";
import { AgentOutputStatusProviderTest } from "../../workspace-state/testing.js";
import { prepareCompositeChildPlan, prepareExecutionCandidate } from "../index.js";
import { isExecutionCandidateFresh } from "./execution-candidate.js";

/** A plan's data, with every function (step bodies) reduced to a marker. */
const planData = (plan: Plan<unknown, unknown>): unknown =>
  JSON.parse(
    JSON.stringify(plan, (_key, value: unknown) =>
      typeof value === "function" ? "<function>" : value,
    ),
  );

/** A project workspace on disk with settings, a lockfile and the given files. */
const workspace = (files: Readonly<Record<string, string>> = {}) =>
  Effect.gen(function* () {
    const live = yield* FileSystem.FileSystem;
    const root = yield* live.makeTempDirectoryScoped();
    yield* live.writeFileString(`${root}/axm.json`, JSON.stringify({ agents: ["claude-code"] }));
    yield* live.writeFileString(`${root}/axm.lock`, "version = 1\n");
    for (const [relative, contents] of Object.entries(files)) {
      const target = `${root}/${relative}`;
      yield* live.makeDirectory(target.slice(0, target.lastIndexOf("/")), { recursive: true });
      yield* live.writeFileString(target, contents);
    }
    return root;
  });

const workspaceState = (root: string, fileSystem?: FileSystem.FileSystem) => {
  const state = WorkspaceStateLive({
    projectRoot: decodeAbsolutePathSync(root),
    scope: "project",
    allowUninitialized: true,
  }).pipe(
    Layer.provide(RegistryClientFactoryTest(OfflineHttpClient)),
    Layer.provide(
      ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${root}/home` } })),
    ),
  );
  return fileSystem === undefined
    ? state
    : state.pipe(Layer.provideMerge(Layer.succeed(FileSystem.FileSystem, fileSystem)));
};

const run = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(
    Effect.scoped,
    Effect.provide(Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest)),
  );

/** Prepare one plan as a sealed candidate and as a composite child. */
const prepareBoth = <Requirements, Output>(
  plan: Plan<Requirements, Output>,
  agentOutputOperations?: ReadonlyArray<AgentOutputOperation>,
) =>
  Effect.gen(function* () {
    const options = agentOutputOperations === undefined ? undefined : { agentOutputOperations };
    const sealed = yield* prepareExecutionCandidate(plan, options).pipe(Effect.result);
    const composite = yield* prepareCompositeChildPlan(plan, options).pipe(Effect.result);
    return { sealed, composite };
  });

const step = ({
  artifact,
  ...overrides
}: Partial<Omit<ReadyJobStep, "readiness" | "proposal">> = {}): ReadyJobStep => ({
  readiness: "ready",
  label: "Install review",
  key: "skill:review",
  run: Effect.die("Preparation never applies"),
  ...overrides,
  ...(artifact === undefined ? { proposal: "updated" as const } : { artifact }),
});

const planOf = (steps: ReadonlyArray<ReadyJobStep>, extra: Partial<Plan> = {}): Plan => ({
  _tag: "Plan",
  name: "Install review",
  description: Option.none(),
  jobs: [{ concurrency: 1, steps }],
  ...extra,
});

describe("composite child plans", () => {
  it.effect.each([false, true])(
    "ordinary child selection keeps sibling observations and the parent alone seals its files (material: %s)",
    (hasMaterial) =>
      run(
        Effect.gen(function* () {
          const live = yield* FileSystem.FileSystem;
          const root = yield* workspace({ "sibling.txt": "shared", "source.txt": "sealed" });
          const seen: Array<string> = [];
          const io = FileSystem.make({
            ...live,
            readFile: (file) =>
              live.readFile(file).pipe(
                Effect.tap((bytes) =>
                  Effect.sync(() => {
                    if (file.endsWith("sibling.txt") || file.endsWith("source.txt"))
                      seen.push(new TextDecoder().decode(bytes));
                  }),
                ),
              ),
          });
          const readSibling = Effect.flatMap(FileSystem.FileSystem, (fs) =>
            fs.readFileString(`${root}/sibling.txt`),
          );
          const child = planOf([step()], { materialPaths: hasMaterial ? ["source.txt"] : [] });
          yield* workspaceQuery(
            Effect.gen(function* () {
              expect(yield* readSibling).toBe("shared");
              const selected = yield* prepareCompositeChildPlan(child);
              expect(yield* readSibling).toBe("shared");
              expect(seen).toEqual(["shared"]);
              const parent = yield* prepareExecutionCandidate(planOf([step()]), {
                childMaterials: [selected.materials],
              });
              expect(parent.materialPaths.some((file) => file.endsWith("/source.txt"))).toBe(
                hasMaterial,
              );
            }),
          ).pipe(
            Effect.provide(
              Layer.mergeAll(
                workspaceState(root, io),
                AgentOutputStatusProviderTest,
                SourceHostProvidersTest({}),
              ),
            ),
          );
          expect(seen).toEqual(hasMaterial ? ["shared", "sealed"] : ["shared"]);
        }),
      ),
  );

  it.effect("keep a foreign obstruction's error step", () =>
    run(
      Effect.gen(function* () {
        const root = yield* workspace();
        const location = (
          ownership: NativeLocationOutcome["ownership"],
        ): NativeLocationOutcome => ({
          scope: "project",
          address: { kind: "entry", path: `${root}/.claude/skills/review` },
          aliases: [`${root}/.claude/skills/review`],
          configuredConsumers: ["claude-code"],
          potentialReaders: ["claude-code"],
          policyReasons: [],
          ownership,
          state: ownership === "absent" ? "created" : "blocked",
          availability: [],
        });
        const plan = planOf([
          step({
            artifact: {
              path: "skills/review",
              scope: "project",
              change: "created",
              nativeLocations: [location("absent")],
            },
          }),
        ]);
        const prepared = yield* prepareBoth(plan, [
          { extensionType: "skill", name: "review", plannedState: "enabled" },
        ]).pipe(
          Effect.provide(workspaceState(root)),
          Effect.provideService(AgentOutputStatusProvider, {
            byExtensionType: {
              skill: (request) =>
                Effect.succeed(
                  new Map(
                    request.rows.map((row) => [
                      row.name,
                      {
                        agentOutputStatuses: [
                          {
                            extensionType: "skill",
                            name: row.name,
                            agentId: "claude-code",
                            outcome: "blocked",
                            reasonCode: "native-content-conflict",
                            reason: "Foreign primary entry",
                          },
                        ],
                        nativeLocations: [location("unowned")],
                      },
                    ]),
                  ),
                ),
            },
          }),
        );
        if (prepared.sealed._tag !== "Success" || prepared.composite._tag !== "Success")
          return expect.unreachable("Expected both preparations to succeed");
        const steps = prepared.composite.success.plan.jobs.flatMap((job) => job.steps);
        expect(steps.map((planned) => planned.readiness)).toEqual(["error"]);
        expect(planData(prepared.composite.success.plan)).toEqual(
          planData(prepared.sealed.success.plan),
        );
      }),
    ),
  );

  it.effect.each([false, true])(
    "keep both seals around an external execution review (edit during review: %s)",
    (edit) =>
      run(
        Effect.gen(function* () {
          const live = yield* FileSystem.FileSystem;
          const root = yield* workspace({ "source/src/hook.sh": "echo original\n" });
          const source = `${root}/source`;
          const manifest = `${source}/hook.json`;
          const script = `${source}/src/hook.sh`;
          yield* live.writeFileString(
            manifest,
            JSON.stringify({
              owner: "@acme",
              type: "hook",
              name: "audit",
              version: "1.0.0",
              bindings: {
                stop: { event: "native", effects: [], coverage: "matched", onFailure: "host" },
              },
              implementations: [
                {
                  id: "claude",
                  protocol: "claude-code",
                  bindings: [
                    {
                      id: "stop",
                      event: "Stop",
                      handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
                    },
                  ],
                },
              ],
            }),
          );
          // The review reads the hook from its own captured copy: an edit at
          // that moment lands between the two seals around the review.
          let reviewed = false;
          const filesystem = FileSystem.make({
            ...live,
            readFile: (target) =>
              live.readFile(target).pipe(
                Effect.tap(() =>
                  target.endsWith("hook.json") && target !== manifest
                    ? Effect.gen(function* () {
                        reviewed = true;
                        if (edit) yield* live.writeFileString(script, "echo changed!\n");
                      })
                    : Effect.void,
                ),
              ),
          });
          const hook = decodeExtensionNameSync("audit");
          const ref: HookExtensionRef = {
            type: "hook",
            name: hook,
            owner: decodeHandleSync("@acme"),
            hook: { name: hook },
            refType: "local",
            source: { type: "local", path: source },
            location: `file://${source}`,
          };
          const plan = planOf(
            [
              step({
                label: "audit",
                key: "hook:audit",
                exposureRefs: [ref],
                artifact: {
                  path: ".claude/settings.json",
                  change: "created",
                  scope: "project",
                  agents: ["claude-code"],
                },
              }),
            ],
            { name: "Expose audit", materialPaths: [source] },
          );
          const services = Layer.mergeAll(
            workspaceState(root, filesystem),
            AgentOutputStatusProviderTest,
            SourceHostProvidersTest({}),
          );
          const prepared = yield* prepareCompositeChildPlan(plan).pipe(
            Effect.result,
            Effect.provide(services),
          );
          expect(reviewed).toBe(true);
          if (edit) {
            expect(prepared._tag === "Failure" ? prepared.failure._tag : prepared._tag).toBe(
              "StaleExecutionCandidate",
            );
            return;
          }
          if (prepared._tag !== "Success")
            return expect.unreachable("Expected the reviewed child to be prepared");
          expect(
            prepared.success.plan.riskConditions?.some(
              (risk) =>
                risk.level === "override-required" &&
                risk.executionChanges?.some((change) => change.name === "audit"),
            ),
          ).toBe(true);
          const parent = prepareExecutionCandidate(
            planOf([step()], { materialPaths: ["another.txt"] }),
            {
              childMaterials: [prepared.success.materials],
            },
          ).pipe(Effect.provide(services));
          const sealed = yield* parent;
          expect(yield* isExecutionCandidateFresh(sealed)).toBe(true);
          yield* live.writeFileString(script, "changed after the child review");
          expect(yield* isExecutionCandidateFresh(sealed)).toBe(false);
          expect((yield* parent.pipe(Effect.flip))._tag).toBe("StaleExecutionCandidate");
        }),
      ),
  );
});
