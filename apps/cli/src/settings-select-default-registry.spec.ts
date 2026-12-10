import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { pathToFileURL } from "node:url";

import { SettingsReader, workspaceQuery } from "@agentxm/workspace-kernel/workspace-state";
import { WorkspaceStateTest } from "@agentxm/workspace-kernel/workspace-state/testing";
import { WorkspaceFileWriteLocksLive } from "@agentxm/workspace-kernel/settlement/live";
import { FileSystemRecorder, layerRecordingFileSystem } from "@agentxm/test-support";
import { ReadableFileVersionsLive } from "@agentxm/workspace-kernel/locations/live";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import { vi } from "vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { RegistryContext, type RegistrySelectionFailure } from "@agentxm/registry-client";
import {
  registrySelectionFailedStepFailure,
  registrySourceUnknownStepFailure,
} from "@agentxm/workspace-kernel/planning";
import { defineSpecification } from "@agentxm/specification-metadata";

import { InvocationProjectSettings, makeRegistryContextLayer } from "./runtime.js";

export const specification = defineSpecification({
  requirement: "cli/settings-select-default-registry",
  title: "Settings select one default Registry",
  statement:
    "AXM shall select one effective default Registry from project settings, then user settings, then the built-in AgentXM source, and an explicit Registry only by a configured source name or an http(s) origin; shall treat a malformed settings document, an invalid, reserved, or duplicate source name, an unknown selected source, or a Registry location that is not an http(s) origin or a file URL as a typed failure naming the settings that caused it, never selecting another Registry; and shall read and validate that selection only when a command first needs a Registry.",
  class: "functional",
  role: "interface",
  goals: ["machine-automation", "extension-adoption", "actionable-diagnostics"],
  boundary: "platform",
  boundaryRationale:
    "The composition root reads real project and user settings through the production document loaders; built-CLI authentication, non-Registry commands, and publish rows are bound evidence for the process boundary.",
  methods: ["example", "decision-table"],
  derivedFrom: [
    "apps/cli/help/topics/settings.md",
    "apps/cli/src/runtime.ts",
    "packages/core/workspace-kernel/src/workspace-state/workspace/registry-selection.ts",
    "extension-identity/registry-endpoints-have-one-meaning",
  ],
  supersedes: [
    "cli/environment-selects-built-in-extension-source",
    "cli/environment-selects-registry-services",
  ],
  assumptions: [],
  openQuestions: [],
});

interface SettingsFixture {
  readonly project: string;
  readonly home: string;
  readonly projectSettings: string;
  readonly userSettings: string;
  readonly cleanup: () => void;
}

const makeSettingsFixture = (): SettingsFixture => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-default-registry-"));
  const project = path.join(root, "project");
  const home = path.join(root, "home");
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(path.join(home, ".axm", "workspace"), { recursive: true });
  return {
    project,
    home,
    projectSettings: path.join(project, "axm.json"),
    userSettings: path.join(home, ".axm", "workspace", "axm.json"),
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
};

const source = (name: string, location: string) => ({ name, type: "registry", location });

const writeSettings = (file: string, value: unknown): void =>
  fs.writeFileSync(file, typeof value === "string" ? value : JSON.stringify(value));

const contextFor = (fixture: SettingsFixture, explicit: Option.Option<string> = Option.none()) =>
  Layer.provide(
    makeRegistryContextLayer(decodeAbsolutePathSync(fixture.project), explicit),
    Layer.merge(
      ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: fixture.home } })),
      NativePlatformTest,
    ),
  );

/** The selection the invocation's operation addresses, as `{ name, href, reason }`. */
const select = (fixture: SettingsFixture, explicit: Option.Option<string> = Option.none()) =>
  Effect.flatMap(RegistryContext, (context) => context.bound).pipe(
    Effect.map((bound) => ({
      name: bound.name,
      href: bound.endpoint.href,
      reason: bound.reason,
      settingsPath: Option.getOrUndefined(bound.settingsPath),
    })),
    Effect.provide(contextFor(fixture, explicit)),
  );

const failureOf = (fixture: SettingsFixture, explicit: Option.Option<string> = Option.none()) =>
  select(fixture, explicit).pipe(Effect.flip);

/** What a person or agent is shown for a selection failure. */
const describeFailure = (failure: RegistrySelectionFailure): string => {
  const rendered =
    failure._tag === "RegistrySourceUnknown"
      ? registrySourceUnknownStepFailure(failure)
      : registrySelectionFailedStepFailure(failure);
  return JSON.stringify({
    detail: rendered.detail,
    problem: rendered.problem,
    suggestions: rendered.suggestions,
  });
};

const withFixture = <A, E>(
  setup: (fixture: SettingsFixture) => void,
  body: (fixture: SettingsFixture) => Effect.Effect<A, E>,
) => {
  const fixture = makeSettingsFixture();
  setup(fixture);
  return body(fixture).pipe(Effect.ensuring(Effect.sync(fixture.cleanup)));
};

describe("Settings-selected default Registry", () => {
  it.effect("uses the immutable built-in when neither scope selects a source", () =>
    withFixture(
      () => undefined,
      (fixture) =>
        Effect.gen(function* () {
          expect(yield* select(fixture)).toEqual({
            name: "agentxm",
            href: "https://registry.agentxm.ai",
            reason: "built-in",
            settingsPath: undefined,
          });
        }),
    ),
  );

  it.effect("uses the user default when the project has no selection", () =>
    withFixture(
      (fixture) =>
        writeSettings(fixture.userSettings, {
          defaultRegistry: "company",
          sources: [source("company", "https://registry.company.test")],
        }),
      (fixture) =>
        Effect.gen(function* () {
          expect(yield* select(fixture)).toEqual({
            name: "company",
            href: "https://registry.company.test",
            reason: "user-default",
            settingsPath: fixture.userSettings,
          });
        }),
    ),
  );

  it.effect("uses the project default before the user default", () =>
    withFixture(
      (fixture) => {
        writeSettings(fixture.userSettings, {
          defaultRegistry: "company",
          sources: [source("company", "https://registry.company.test")],
        });
        writeSettings(fixture.projectSettings, {
          defaultRegistry: "project",
          sources: [source("project", "https://registry.project.test")],
        });
      },
      (fixture) =>
        Effect.gen(function* () {
          expect(yield* select(fixture)).toMatchObject({
            name: "project",
            href: "https://registry.project.test",
            reason: "project-default",
          });
        }),
    ),
  );

  it.effect.each([
    { configured: "http://localhost:4300/", rendered: "http://localhost:4300" },
  ] as const)("canonicalizes $configured to its origin", ({ configured, rendered }) =>
    withFixture(
      (fixture) =>
        writeSettings(fixture.projectSettings, {
          defaultRegistry: "company",
          sources: [source("company", configured)],
        }),
      (fixture) =>
        Effect.gen(function* () {
          expect((yield* select(fixture)).href).toBe(rendered);
        }),
    ),
  );

  it.effect("keeps a file-backed default Registry as its canonical directory URL", () =>
    withFixture(
      (fixture) => {
        fs.mkdirSync(path.join(fixture.project, "registry"));
        writeSettings(fixture.projectSettings, {
          defaultRegistry: "fixture",
          sources: [
            source("fixture", `${pathToFileURL(path.join(fixture.project, "registry")).href}/`),
          ],
        });
      },
      (fixture) =>
        Effect.gen(function* () {
          expect((yield* select(fixture)).href).toBe(
            pathToFileURL(path.join(fixture.project, "registry")).href,
          );
        }),
    ),
  );

  it.effect("selects an explicit Registry by configured name or http(s) origin", () =>
    withFixture(
      (fixture) =>
        writeSettings(fixture.projectSettings, {
          sources: [source("company", "https://registry.company.test")],
        }),
      (fixture) =>
        Effect.gen(function* () {
          expect(yield* select(fixture, Option.some("company"))).toMatchObject({
            name: "company",
            href: "https://registry.company.test",
            reason: "named-source",
            settingsPath: fixture.projectSettings,
          });
          expect(yield* select(fixture, Option.some("https://registry.other.test/"))).toMatchObject(
            { href: "https://registry.other.test", reason: "explicit-url" },
          );
        }),
    ),
  );

  it.effect("refuses an unknown default or named source instead of selecting another", () =>
    withFixture(
      (fixture) => writeSettings(fixture.projectSettings, { defaultRegistry: "missing" }),
      (fixture) =>
        Effect.gen(function* () {
          const unknownDefault = yield* failureOf(fixture);
          expect(unknownDefault).toMatchObject({
            _tag: "RegistrySourceUnknown",
            name: "missing",
            scope: "project",
            settingsPath: Option.some(fixture.projectSettings),
          });
          // An explicit selection does not excuse settings that cannot select
          // a default.
          const explicit = yield* failureOf(fixture, Option.some("https://registry.other.test"));
          expect(explicit._tag).toBe("RegistrySourceUnknown");
        }),
    ),
  );

  it.effect("refuses an explicit name no settings configure", () =>
    withFixture(
      () => undefined,
      (fixture) =>
        Effect.gen(function* () {
          expect(yield* failureOf(fixture, Option.some("company"))).toMatchObject({
            _tag: "RegistrySourceUnknown",
            name: "company",
            scope: "explicit",
          });
        }),
    ),
  );

  it.effect.each([
    { selector: "https://registry.example.test/axm", problem: "path" },
    { selector: "https://user:hunter2@registry.example.test", problem: "credentials" },
    { selector: "file:///srv/registry", problem: "file URL" },
  ] as const)("refuses --registry $selector ($problem) without echoing secrets", ({ selector }) =>
    withFixture(
      () => undefined,
      (fixture) =>
        Effect.gen(function* () {
          const failure = yield* failureOf(fixture, Option.some(selector));
          expect(failure._tag).toBe("RegistrySelectionFailed");
          expect(describeFailure(failure)).toContain("--registry");
          expect(describeFailure(failure)).not.toContain("hunter2");
        }),
    ),
  );

  it.effect.each([
    {
      label: "a path-hosted http(s) location",
      settings: { defaultRegistry: "company", sources: [source("company", "https://x.test/axm")] },
    },
    {
      label: "a location with embedded credentials",
      settings: { sources: [source("company", "https://user:hunter2@x.test")] },
    },
    {
      label: "a reserved source name",
      settings: { sources: [source("local", "https://registry.company.test")] },
    },
    {
      label: "duplicate source names",
      settings: {
        sources: [
          source("company", "https://registry.company.test"),
          source("company", "https://registry.other.test"),
        ],
      },
    },
    { label: "a malformed document", settings: "{ not json" },
  ] as const)("refuses $label as a typed settings failure", ({ settings }) =>
    withFixture(
      (fixture) => writeSettings(fixture.projectSettings, settings),
      (fixture) =>
        Effect.gen(function* () {
          for (const explicit of [Option.none(), Option.some("https://registry.other.test")]) {
            const failure = yield* failureOf(fixture, explicit);
            expect(failure._tag).toBe("RegistrySelectionFailed");
            expect(describeFailure(failure)).toContain(fixture.projectSettings);
            expect(describeFailure(failure)).not.toContain("hunter2");
          }
        }),
    ),
  );

  it.effect("refuses project settings it cannot read, naming the file", () =>
    withFixture(
      // A directory where the settings document belongs exists but cannot be
      // read as one.
      (fixture) => fs.mkdirSync(fixture.projectSettings),
      (fixture) =>
        Effect.gen(function* () {
          for (const explicit of [Option.none(), Option.some("https://registry.other.test")]) {
            const failure = yield* failureOf(fixture, explicit);
            // Unreadable storage, not invalid content, and never another Registry.
            expect(
              failure._tag === "RegistrySelectionFailed"
                ? registrySelectionFailedStepFailure(failure)
                : failure,
            ).toMatchObject({ category: "unavailable", title: "Workspace settings unreadable" });
            expect(describeFailure(failure)).toContain(fixture.projectSettings);
          }
        }),
    ),
  );

  it.effect(
    "shares only the two settings documents across Registry decisions and observes edits on the next invocation",
    () =>
      withFixture(
        (fixture) => {
          writeSettings(fixture.projectSettings, { defaultRegistry: "company" });
          writeSettings(fixture.userSettings, {
            sources: [source("company", "https://registry.company.test")],
          });
          // A Registry operation can proceed in a project whose local extension layout is unusable.
          fs.writeFileSync(path.join(fixture.project, "skills"), "not a directory");
        },
        (fixture) =>
          Effect.gen(function* () {
            const reads: string[] = [];
            const listings: string[] = [];
            const recorded = Layer.effect(
              FileSystem.FileSystem,
              Effect.gen(function* () {
                const live = yield* FileSystem.FileSystem;
                return {
                  ...live,
                  readFileString: (file, encoding) => {
                    reads.push(file);
                    return live.readFileString(file, encoding);
                  },
                  readDirectory: (directory, options) => {
                    listings.push(directory);
                    return live.readDirectory(directory, options);
                  },
                } satisfies FileSystem.FileSystem;
              }),
            ).pipe(Layer.provideMerge(NativePlatformTest));
            const context = Layer.provide(
              makeRegistryContextLayer(decodeAbsolutePathSync(fixture.project), Option.none()),
              Layer.merge(
                recorded,
                ConfigProvider.layer(
                  ConfigProvider.fromEnv({ env: { AXM_USER_HOME: fixture.home } }),
                ),
              ),
            );
            yield* Effect.gen(function* () {
              const registries = yield* RegistryContext;
              expect(reads).toEqual([]);
              expect((yield* registries.bound).endpoint.href).toBe("https://registry.company.test");
              writeSettings(fixture.projectSettings, "{");
              const decisions = yield* Effect.all(
                [registries.defaultBound, registries.target(Option.some("company"))],
                { concurrency: 2 },
              );
              expect(decisions.map((bound) => bound.endpoint.href)).toEqual([
                "https://registry.company.test",
                "https://registry.company.test",
              ]);
              expect(reads.map((name) => fs.realpathSync(name))).toEqual(
                [fixture.projectSettings, fixture.userSettings].map((name) =>
                  fs.realpathSync(name),
                ),
              );
              expect(
                listings.filter((name) => name.startsWith(fixture.project + path.sep)),
              ).toEqual([]);
            }).pipe(Effect.provide(context));
            const failure = yield* failureOf(fixture);
            expect(failure._tag).toBe("RegistrySelectionFailed");
            expect(describeFailure(failure)).toContain("axm.json");
          }),
      ),
  );

  it.effect(
    "shares working settings between invocation selection and workspace readers while preserving each lifetime",
    () =>
      withFixture(
        (fixture) => {
          writeSettings(fixture.projectSettings, {
            defaultRegistry: "company",
            agents: ["claude-code"],
          });
          writeSettings(fixture.userSettings, {
            sources: [source("company", "https://before.example.test")],
          });
        },
        (fixture) =>
          Effect.gen(function* () {
            const reads: string[] = [];
            const counted = Layer.effect(
              FileSystem.FileSystem,
              Effect.gen(function* () {
                const live = yield* FileSystem.FileSystem;
                const record = (file: string) => {
                  if (path.basename(file) === "axm.json") reads.push(fs.realpathSync(file));
                };
                return {
                  ...live,
                  readFile: (file) =>
                    Effect.suspend(() => {
                      record(file);
                      return live.readFile(file);
                    }),
                  readFileString: (file, encoding) =>
                    Effect.suspend(() => {
                      record(file);
                      return live.readFileString(file, encoding);
                    }),
                } satisfies FileSystem.FileSystem;
              }),
            ).pipe(Layer.provideMerge(NativePlatformTest));
            const projectRoot = decodeAbsolutePathSync(fs.realpathSync(fixture.project));
            const builtInSources = [] as const;
            const config = ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: fs.realpathSync(fixture.home) } }),
            );
            const state = WorkspaceStateTest({
              scope: "project",
              projectRoot,
              builtInSources,
            }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
            const registries = makeRegistryContextLayer(projectRoot, Option.none(), builtInSources);
            const environment = Layer.merge(state, registries).pipe(
              Layer.provideMerge(Layer.merge(counted, config)),
            );
            const documents = [fixture.projectSettings, fixture.userSettings]
              .map((file) => fs.realpathSync(file))
              .sort();
            yield* Effect.gen(function* () {
              const registry = yield* RegistryContext;
              const wireFileSystem = yield* FileSystem.FileSystem;
              const fromWire = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
                Effect.provideService(effect, FileSystem.FileSystem, wireFileSystem);
              const settings = yield* SettingsReader;
              const invocation = yield* InvocationProjectSettings;
              const currentHost = settings.registrySourceHosts.pipe(
                Effect.map((hosts) => hosts[0]?.location.href),
              );
              reads.length = 0;
              writeSettings(fixture.userSettings, {
                sources: [source("company", "https://first.example.test")],
              });
              const decisions = yield* workspaceQuery(
                Effect.all(
                  [
                    currentHost,
                    fromWire(registry.bound),
                    fromWire(registry.target(Option.some("company"))),
                    fromWire(registry.defaultBound),
                    currentHost,
                    fromWire(invocation.configuredAgents),
                    settings.configuredAgents,
                  ],
                  { concurrency: 7 },
                ),
              );
              expect(decisions[0]).toBe("https://first.example.test");
              expect(decisions[4]).toBe(decisions[0]);
              expect(decisions[5]).toEqual(["claude-code"]);
              expect(decisions[6]).toEqual(decisions[5]);
              expect(decisions[1].endpoint.href).toBe(decisions[0]);
              expect(decisions[2].settingsPath).toEqual(
                Option.some(fs.realpathSync(fixture.userSettings)),
              );
              expect(decisions[3].endpoint.href).toBe(decisions[0]);
              expect([...reads].sort()).toEqual(documents);
              writeSettings(fixture.userSettings, {
                sources: [source("company", "https://second.example.test")],
              });
              writeSettings(fixture.projectSettings, {
                defaultRegistry: "company",
                agents: ["codex"],
              });
              expect(
                yield* workspaceQuery(Effect.all([currentHost, settings.configuredAgents])),
              ).toEqual(["https://second.example.test", ["codex"]]);
              expect(yield* invocation.configuredAgents).toEqual(["claude-code"]);
              expect((yield* registry.bound).endpoint.href).toBe("https://first.example.test");
              expect([...reads].sort()).toEqual([...documents, ...documents].sort());
            }).pipe(Effect.provide(environment));
            expect((yield* select(fixture)).href).toBe("https://second.example.test");
          }),
      ),
  );

  it.effect.each([
    "unchanged",
    "replaced",
    "malformed",
    "unsupported-unchanged",
    "unsupported-replaced",
  ] as const)(
    "confirms the constructed workspace settings when Registry selection first runs after a query (%s)",
    (change) =>
      withFixture(
        (fixture) => {
          writeSettings(fixture.projectSettings, { defaultRegistry: "company", agents: ["codex"] });
          writeSettings(fixture.userSettings, {
            sources: [source("company", "https://first.example.test")],
          });
        },
        (fixture) => {
          const projectRoot = decodeAbsolutePathSync(fs.realpathSync(fixture.project));
          const projectFile = fs.realpathSync(fixture.projectSettings);
          const userFile = fs.realpathSync(fixture.userSettings);
          const supported = !change.startsWith("unsupported");
          const unchanged = change.endsWith("unchanged");
          const initialProject = fs.readFileSync(projectFile, "utf8");
          const initialUser = fs.readFileSync(userFile, "utf8");
          const state = WorkspaceStateTest({ scope: "project", projectRoot }).pipe(
            Layer.provide(WorkspaceFileWriteLocksLive),
          );
          const host = Layer.merge(
            NativePlatformTest,
            layerRecordingFileSystem(NativePlatformTest),
          );
          const versioned = supported
            ? ReadableFileVersionsLive.pipe(Layer.provideMerge(host))
            : host;
          const configuration = ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: fs.realpathSync(fixture.home) } }),
          );
          const environment = Layer.merge(
            state,
            makeRegistryContextLayer(projectRoot, Option.none()),
          ).pipe(Layer.provideMerge(Layer.merge(versioned, configuration)));
          return Effect.acquireUseRelease(
            Effect.sync(() => vi.spyOn(JSON, "parse")),
            (parse) =>
              Effect.gen(function* () {
                const recorder = yield* FileSystemRecorder;
                const settings = yield* SettingsReader;
                expect(yield* workspaceQuery(settings.configuredAgents)).toEqual(["codex"]);
                expect([
                  recorder.contentReads(projectFile),
                  recorder.contentReads(userFile),
                ]).toEqual([supported ? 1 : 2, 1]);
                if (!unchanged) {
                  const next = userFile + ".replacement";
                  writeSettings(
                    next,
                    change === "malformed"
                      ? "{"
                      : { sources: [source("company", "https://other.example.test")] },
                  );
                  fs.renameSync(next, userFile);
                }
                const registry = yield* RegistryContext;
                const result = yield* registry.bound.pipe(Effect.result);
                if (change === "malformed")
                  expect(result).toMatchObject({
                    _tag: "Failure",
                    failure: { _tag: "RegistrySelectionFailed" },
                  });
                else
                  expect(result).toMatchObject({
                    _tag: "Success",
                    success: {
                      endpoint: {
                        href: unchanged
                          ? "https://first.example.test"
                          : "https://other.example.test",
                      },
                    },
                  });
                expect([
                  recorder.contentReads(projectFile),
                  recorder.contentReads(userFile),
                ]).toEqual([supported ? 1 : 3, supported && unchanged ? 1 : 2]);
                expect(parse.mock.calls.filter(([raw]) => raw === initialProject)).toHaveLength(1);
                expect(parse.mock.calls.filter(([raw]) => raw === initialUser)).toHaveLength(1);
                if (!unchanged) {
                  const replaced = fs.readFileSync(userFile, "utf8");
                  expect(parse.mock.calls.filter(([raw]) => raw === replaced)).toHaveLength(1);
                }
              }).pipe(Effect.provide(environment)),
            (parse) =>
              Effect.sync(() => {
                parse.mockRestore();
              }),
          );
        },
      ),
  );

  it.effect.each(["git-index", "initial-settings"] as const)(
    "invocation Registry selection reads persisted working settings when the caller uses %s",
    (view) =>
      withFixture(
        (fixture) => {
          writeSettings(fixture.userSettings, {
            defaultRegistry: "company",
            sources: [source("company", "https://persisted.example.test")],
          });
          if (view === "git-index") writeSettings(fixture.projectSettings, {});
        },
        (fixture) =>
          Effect.gen(function* () {
            const projectRoot = decodeAbsolutePathSync(fs.realpathSync(fixture.project));
            const config = ConfigProvider.layer(
              ConfigProvider.fromEnv({ env: { AXM_USER_HOME: fs.realpathSync(fixture.home) } }),
            );
            const state = WorkspaceStateTest({
              scope: "project",
              projectRoot,
              allowUninitialized: true,
              ...(view === "git-index"
                ? {
                    observationView: {
                      kind: "git-index",
                      readRoot: projectRoot,
                      displayRoot: projectRoot,
                      fingerprint: "captured-index",
                    },
                  }
                : { initialSettings: { defaultRegistry: "pending" } }),
            }).pipe(Layer.provide(WorkspaceFileWriteLocksLive));
            const selected = makeRegistryContextLayer(projectRoot, Option.none());
            const environment = Layer.merge(state, selected).pipe(
              Layer.provideMerge(Layer.merge(NativePlatformTest, config)),
            );
            yield* workspaceQuery(
              Effect.gen(function* () {
                const settings = yield* SettingsReader;
                expect(yield* settings.defaultRegistry).toBe(
                  view === "git-index" ? "agentxm" : "pending",
                );
                const registry = yield* RegistryContext;
                const [bound, named] = yield* Effect.all(
                  [registry.bound, registry.target(Option.some("company"))],
                  { concurrency: 2 },
                );
                expect(bound.endpoint.href).toBe("https://persisted.example.test");
                expect(named.settingsPath).toEqual(
                  Option.some(fs.realpathSync(fixture.userSettings)),
                );
              }),
            ).pipe(Effect.provide(environment));
          }),
      ),
  );

  it.effect("reads no settings until the selection is first needed", () =>
    withFixture(
      (fixture) => writeSettings(fixture.projectSettings, "{ not json"),
      (fixture) =>
        Effect.gen(function* () {
          // Building the context succeeds over malformed settings; only asking
          // for the Registry reports them.
          const context = yield* RegistryContext;
          const failure = yield* context.bound.pipe(Effect.flip);
          expect(failure._tag).toBe("RegistrySelectionFailed");
        }).pipe(Effect.provide(contextFor(fixture))),
    ),
  );
});
