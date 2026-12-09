import { SourceHashSchema } from "@agentxm/extension-model/unstable/sources/source-hash";
import { NativePlatformTest } from "../../locations/testing.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { SkillExtensionTarget } from "../../workspace-state/index.js";
/**
 * Unit tests for extension operation helpers.
 */

import { describe, expect, it } from "@effect/vitest";
import { afterEach, beforeEach, vi } from "vitest";
import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { protectWorkspacePath, recordFootprint } from "../../settlement/index.js";
import { WorkspaceTransactionScopeTest } from "../../settlement/testing.js";
import { FootprintRecorderTest } from "../../planning/testing.js";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import * as Option from "effect/Option";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import {
  buildAuthoredExtensionStep,
  buildInstallOperation,
  buildNewExtensionStep,
  buildSettledInstallStep,
  buildUninstallOperation,
} from "./operations.js";
import type { CallerStepFailure } from "./operations.js";
import { SourceAuthorityBlocked } from "../../resolution/index.js";
import { StepFailure, type ScaffoldedExtensionUnresolved } from "../../operations/index.js";
import {
  recipeWorkspace,
  type RecipeWriteFaults,
  exactVersion,
  extensionName,
  handle,
} from "../test-helpers.js";
import type { ExtensionManagerFailure, ManagerRequirements } from "../../materialization/index.js";
import {
  type AuthorMaterialization,
  type InstallMaterialization,
  type UninstallMaterialization,
} from "../../materialization/index.js";
import type { RecipeRequirements } from "./operations.js";
import type {
  RegistrySkillRef,
  SkillExtensionRef,
  WorkspaceSkillRef,
} from "@agentxm/extension-model/unstable/extensions/refs/skill";
import { CanonicalPackageProbeFailed } from "../../acquisition/index.js";

/**
 * The recipes open a real workspace transaction, so every step runs against a
 * throwaway workspace whose transition lock is an in-memory world. Restoration
 * is the transaction's own, not a stub's.
 */
let transactionDir: string;

beforeEach(() => {
  transactionDir = nodeFs.realpathSync(
    nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-recipe-")),
  );
});

afterEach(() => {
  nodeFs.rmSync(transactionDir, { recursive: true, force: true });
});

const grounded = <A, E>(
  effect: Effect.Effect<A, E, RecipeRequirements | ManagerRequirements>,
  writes: RecipeWriteFaults = {},
) =>
  effect.pipe(
    Effect.provide(
      Layer.provideMerge(
        recipeWorkspace(transactionDir, writes),
        Layer.mergeAll(
          WorkspaceFileWriteLocksLive,
          WorkspaceTransactionScopeTest({
            workspaceDir: nodePath.join(transactionDir, ".axm"),
            settingsPath: nodePath.join(transactionDir, "axm.json"),
            lockPath: nodePath.join(transactionDir, "axm.lock"),
          }),
          NativeWriteAuthorityPermissive,
          FootprintRecorderTest,
          RegistryTransportTest(FetchHttpClient.layer),
        ).pipe(Layer.provideMerge(NativePlatformTest)),
      ),
    ),
  );

/** What a stub manager observed: these recipes never read the content facts. */
const NO_FACTS = undefined;

const toStepFailure = (
  failure: CallerStepFailure<ExtensionManagerFailure | ScaffoldedExtensionUnresolved>,
): StepFailure =>
  failure instanceof SourceAuthorityBlocked
    ? new StepFailure({
        category: "conflict",
        detail: failure.detail,
        suggestions: failure.recovery,
      })
    : new StepFailure({ category: "internal", detail: String(failure) });

const authoredSkillRef = (): WorkspaceSkillRef => {
  const name = extensionName("review");
  return {
    type: "skill",
    refType: "workspace",
    source: {
      type: "workspace",
      owner: handle("@acme"),
      extensionType: "skill",
      name,
    },
    owner: handle("@acme"),
    name,
    version: exactVersion("1.0.0"),
    scope: "project",
    location: nodePath.join(transactionDir, "agent_extensions/@acme/skills/review"),
    sourceHash: SourceHashSchema.make(
      "c97ace4c8fef2cee8fa0f3c9f52aab18dbd4f42438afe362ffb8f75ce4c04b84",
    ),
    skill: { name, description: Option.none(), metadata: Option.none() },
  };
};

describe("buildInstallOperation", () => {
  it("marks an exact yanked registry install as warning-ready", () => {
    const manager = {
      isInstalled: () => Effect.succeed(false),
      materializeInstall: () => Effect.succeed(NO_FACTS),
      acceptedResolution: () => Effect.succeed(Option.none()),
    } satisfies InstallMaterialization<
      SkillExtensionRef,
      void,
      ExtensionManagerFailure,
      ManagerRequirements
    >;
    const name = extensionName("review");
    const ref: RegistrySkillRef = {
      type: "skill",
      refType: "registry",

      publisherBindingId: "hbnd_test",
      source: {
        type: "registry",
        name: "agentxm",
        location: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
        owner: Option.some(handle("@acme")),
      },
      owner: handle("@acme"),
      name,
      version: exactVersion("1.0.0"),
      integrity: Option.none(),
      packages: [],
      lifecycleWarnings: ["@acme/skills/review@1.0.0 is yanked"],
      skill: { name, description: Option.none(), metadata: Option.none() },
    };

    const operation = buildInstallOperation(manager, {
      ref,
      declaration: { name: ref.skill.name, versionRange: Option.none() },
      toStepFailure,
    });

    expect(operation).toMatchObject({
      readiness: "warn",
      warnMessage: "@acme/skills/review@1.0.0 is yanked",
    });
  });

  it.effect("rejects installing over a workspace source before materialization", () =>
    Effect.gen(function* () {
      const materializeInstall = vi.fn(() => Effect.succeed(NO_FACTS));
      const manager = {
        isInstalled: () => Effect.succeed(true),
        materializeInstall,
        getConfiguredSource: () => Effect.succeed(Option.some("workspace")),
        acceptedResolution: () => Effect.succeed(Option.none()),
      } satisfies InstallMaterialization<
        SkillExtensionRef,
        void,
        ExtensionManagerFailure,
        ManagerRequirements
      >;
      const name = extensionName("review");
      const ref: RegistrySkillRef = {
        type: "skill",
        refType: "registry",

        publisherBindingId: "hbnd_test",
        source: {
          type: "registry",
          name: "agentxm",
          location: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
          owner: Option.some(handle("@acme")),
        },
        owner: handle("@acme"),
        name,
        version: exactVersion("1.0.0"),
        integrity: Option.none(),
        packages: [],
        skill: { name, description: Option.none(), metadata: Option.none() },
      };

      // The desired-state graph is the authority for what the workspace holds:
      // it declares the skill as workspace-authored.
      nodeFs.writeFileSync(
        nodePath.join(transactionDir, "axm.json"),
        JSON.stringify({
          owner: "@acme",
          agents: [],
          skills: { review: { source: "workspace", enabled: true } },
        }),
      );
      const operation = buildInstallOperation(manager, {
        ref,
        declaration: { name: ref.skill.name, versionRange: Option.none() },
        toStepFailure,
      });
      if (operation.readiness !== "ready") {
        throw new Error("Expected install operation to be ready");
      }
      const result = yield* grounded(operation.run).pipe(
        Effect.match({
          onFailure: (error) => ({ type: "failure", error }) as const,
          onSuccess: () => ({ type: "success" }) as const,
        }),
      );
      if (result.type !== "failure") {
        throw new Error("Expected workspace source protection to reject the install");
      }

      if (result.error._tag !== "StepFailure") throw new Error(result.error._tag);
      expect(result.error.category).toBe("conflict");
      expect(result.error.detail).toContain("Cannot install over workspace-sourced skill");
      expect(materializeInstall).not.toHaveBeenCalled();
    }),
  );
});

describe("buildSettledInstallStep", () => {
  const name = extensionName("review");
  const registryRef = (lifecycleWarnings: ReadonlyArray<string>): RegistrySkillRef => ({
    type: "skill",
    refType: "registry",
    publisherBindingId: "hbnd_test",
    source: {
      type: "registry",
      name: "agentxm",
      location: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
      owner: Option.some(handle("@acme")),
    },
    owner: handle("@acme"),
    name,
    version: exactVersion("1.0.0"),
    integrity: Option.none(),
    packages: [],
    lifecycleWarnings,
    skill: { name, description: Option.none(), metadata: Option.none() },
  });
  const settled = (ref: RegistrySkillRef) => ({
    type: "skill" as const,
    name,
    acceptedRef: ref,
    acceptedContentKey: "accepted",
    declaration: { name, declaredInSettings: true, versionRange: undefined },
    canonicalPath: "agent_extensions/@acme/skills/review",
    scope: "project" as const,
    packageKey: "package",
    observation: {
      agentOutcomes: [
        {
          extensionType: "skill" as const,
          name,
          agentId: "claude-code",
          outcome: "current" as const,
          reasonCode: "verified-native-unit" as const,
          reason: "Selected native units match desired content.",
        },
      ],
      nativeLocations: [],
    },
  });
  const unusedManager = {
    isInstalled: () => Effect.die("a settled install never asks"),
    materializeInstall: () => Effect.die("a settled install never materializes"),
    acceptedResolution: () => Effect.die("a settled install never resolves"),
  } satisfies InstallMaterialization<
    SkillExtensionRef,
    void,
    ExtensionManagerFailure,
    ManagerRequirements
  >;

  it.effect("keeps the install step's identity and binds nothing it would acquire or expose", () =>
    Effect.gen(function* () {
      const ref = registryRef(["@acme/skills/review@1.0.0 is yanked"]);
      const install = buildInstallOperation(unusedManager, {
        ref,
        declaration: { name, versionRange: Option.none() },
        toStepFailure,
      });
      const step = buildSettledInstallStep({ ref, settled: settled(ref) });
      expect(step).toMatchObject({
        key: install.key,
        label: install.label,
        readiness: "warn",
        warnMessage: "@acme/skills/review@1.0.0 is yanked",
        settled: { members: [] },
      });
      expect(step).not.toHaveProperty("sourceBinding");
      expect(step).not.toHaveProperty("registryBinding");
      expect(step).not.toHaveProperty("acquisitionRefs");
      expect(step).not.toHaveProperty("exposureRefs");
      const artifact = {
        path: "agent_extensions/@acme/skills/review",
        scope: "project",
        change: "unchanged",
        version: "1.0.0",
        agents: ["claude-code"],
        agentOutcomes: settled(ref).observation.agentOutcomes,
        nativeLocations: [],
      };
      expect(step.artifact).toEqual(artifact);
      if (step.readiness === "error") throw new Error(step.errorMessage);
      expect(yield* step.run).toEqual({
        result: "success",
        message: "Applied install operation",
        disposition: "unchanged",
        artifact,
      });
    }),
  );
});

describe("buildNewExtensionStep", () => {
  const workspaceRef = (): WorkspaceSkillRef => {
    const name = extensionName("review");
    return {
      type: "skill",
      refType: "workspace",
      source: {
        type: "workspace",
        owner: handle("@acme"),
        extensionType: "skill",
        name,
      },
      owner: handle("@acme"),
      name,
      version: exactVersion("1.0.0"),
      scope: "project",
      location: nodePath.join(transactionDir, "agent_extensions/@acme/skills/review"),
      sourceHash: SourceHashSchema.make(
        "c97ace4c8fef2cee8fa0f3c9f52aab18dbd4f42438afe362ffb8f75ce4c04b84",
      ),
      skill: { name, description: Option.none(), metadata: Option.none() },
    };
  };

  it.effect.each(["scaffold", "commit"] as const)(
    "rolls back every authoritative surface when %s fails",
    (failureAt) =>
      Effect.gen(function* () {
        // The surfaces are real files under the transaction's workspace, so
        // the assertion observes the transaction's own restoration rather than
        // a stub's simulation of it.
        const surfacePath = (surface: string) => nodePath.join(transactionDir, surface);
        const write = (surface: string) =>
          Effect.gen(function* () {
            const existed = nodeFs.existsSync(surfacePath(surface));
            yield* protectWorkspacePath(surfacePath(surface));
            nodeFs.writeFileSync(surfacePath(surface), surface);
            yield* recordFootprint({
              path: surfacePath(surface),
              change: existed ? "modified" : "created",
            });
          });
        const remove = (surface: string) =>
          Effect.gen(function* () {
            yield* protectWorkspacePath(surfacePath(surface));
            nodeFs.rmSync(surfacePath(surface), { force: true });
            yield* recordFootprint({ path: surfacePath(surface), change: "removed" });
          });
        let listCalls = 0;
        const fail = () =>
          Effect.fail(new CanonicalPackageProbeFailed({ detail: failureAt, cause: undefined }));
        const writes: RecipeWriteFaults = {
          removeAccepted: () => remove("lock"),
          removeEntry: () => remove("settings"),
          setEntry: () =>
            Effect.gen(function* () {
              yield* write("settings");
              if (failureAt === "commit") return yield* fail();
            }),
        };
        const manager = {
          isInstalled: () => Effect.succeed(false),
          listMaterializable: () => {
            listCalls += 1;
            return Effect.succeed(listCalls === 1 ? [] : [workspaceRef()]);
          },
          materializeInstall: () =>
            Effect.gen(function* () {
              yield* write("projection");
              return NO_FACTS;
            }),
          acceptedResolution: () => Effect.succeed(Option.none()),
        } satisfies AuthorMaterialization<
          SkillExtensionRef,
          void,
          ExtensionManagerFailure,
          ManagerRequirements
        >;
        const step = buildNewExtensionStep(manager, {
          target: { type: "skill", name: "review" },
          ref: workspaceRef(),
          versionRange: Option.none(),
          toStepFailure,
          scaffold: Effect.gen(function* () {
            yield* write("canonical");
            if (failureAt === "scaffold") return yield* fail();
          }),
          markAuthored: write("settings"),
          message: "Created review",
        });
        if (step.readiness === "error") throw new Error(step.errorMessage);

        yield* Effect.flip(grounded(step.run, writes));

        expect({
          canonical: nodeFs.existsSync(surfacePath("canonical")),
          settings: nodeFs.existsSync(surfacePath("settings")),
          lock: nodeFs.existsSync(surfacePath("lock")),
          projection: nodeFs.existsSync(surfacePath("projection")),
        }).toEqual({
          canonical: false,
          settings: false,
          lock: false,
          projection: false,
        });
      }),
  );
});

describe("buildAuthoredExtensionStep", () => {
  it.effect("does not touch projections for a disabled authored target by default", () =>
    Effect.gen(function* () {
      const calls: string[] = [];
      const ref = authoredSkillRef();
      const manager = {
        isInstalled: () => Effect.succeed(false),
        listMaterializable: () => Effect.succeed([ref]),
        materializeInstall: () =>
          Effect.sync(() => calls.push("materialize")).pipe(Effect.as(NO_FACTS)),
        materializeDeactivate: () =>
          Effect.sync(() => calls.push("deactivate")).pipe(Effect.as(NO_FACTS)),
        acceptedResolution: () => Effect.succeed(Option.none()),
        getConfiguredSource: () => Effect.succeed(Option.some("workspace:@acme/skills/review")),
      } satisfies AuthorMaterialization<
        SkillExtensionRef,
        void,
        ExtensionManagerFailure,
        ManagerRequirements
      >;
      const step = buildAuthoredExtensionStep(manager, {
        target: { type: "skill", name: extensionName("review") },
        location: ref.location,
        versionRange: Option.none(),
        toStepFailure,
        scaffold: Effect.void,
        markAuthored: Effect.void,
        enabled: false,
        message: "Imported review",
      });
      if (step.readiness === "error") throw new Error(step.errorMessage);

      yield* grounded(step.run);

      expect(calls).toEqual([]);
    }),
  );

  it.effect("hands the install the hash its own transaction listing computed", () =>
    Effect.gen(function* () {
      // The read-only preflight lists the package before it is scaffolded; the
      // transaction lists it again after scaffolding with a different hash.
      const preflightRef = authoredSkillRef();
      const listedRef: WorkspaceSkillRef = {
        ...preflightRef,
        sourceHash: SourceHashSchema.make("1".repeat(64)),
      };
      let listCalls = 0;
      const installs: Array<unknown> = [];
      const manager = {
        isInstalled: () => Effect.succeed(false),
        listMaterializable: () => {
          listCalls += 1;
          return Effect.succeed([listCalls === 1 ? preflightRef : listedRef]);
        },
        materializeInstall: (args) =>
          Effect.sync(() => installs.push(args)).pipe(Effect.as(NO_FACTS)),
        acceptedResolution: () => Effect.succeed(Option.none()),
        getConfiguredSource: () => Effect.succeed(Option.some("workspace:@acme/skills/review")),
      } satisfies AuthorMaterialization<
        SkillExtensionRef,
        void,
        ExtensionManagerFailure,
        ManagerRequirements
      >;
      const step = buildAuthoredExtensionStep(manager, {
        target: { type: "skill", name: extensionName("review") },
        location: listedRef.location,
        versionRange: Option.none(),
        toStepFailure,
        scaffold: Effect.void,
        markAuthored: Effect.void,
        enabled: false,
        materializeWhenDisabled: true,
        message: "Forked review",
      });
      if (step.readiness === "error") throw new Error(step.errorMessage);

      yield* grounded(step.run);

      expect(installs).toMatchObject([
        { preparedSourceHash: { root: listedRef.location, hash: listedRef.sourceHash } },
      ]);
    }),
  );
});

describe("buildUninstallOperation", () => {
  it.effect.each(["materialize", "validate"] as const)(
    "restores all authoritative state when uninstall %s fails",
    (failureAt) =>
      Effect.gen(function* () {
        // The surfaces are real files under the transaction's workspace, so
        // the assertion observes the transaction's own restoration.
        const surfacePath = (surface: string) => nodePath.join(transactionDir, surface);
        for (const surface of ["canonical", "projection", "settings", "lock"]) {
          nodeFs.writeFileSync(surfacePath(surface), surface);
        }
        const present = (surface: string) => nodeFs.existsSync(surfacePath(surface));
        const remove = (surface: string) =>
          Effect.gen(function* () {
            yield* protectWorkspacePath(surfacePath(surface));
            nodeFs.rmSync(surfacePath(surface), { force: true });
            yield* recordFootprint({ path: surfacePath(surface), change: "removed" });
          });
        const fail = () =>
          Effect.fail(new CanonicalPackageProbeFailed({ detail: failureAt, cause: undefined }));
        const writes: RecipeWriteFaults = {
          removeAccepted: () => remove("lock"),
          removeEntry: () => remove("settings"),
        };
        const manager = {
          isInstalled: () =>
            Effect.succeed(
              failureAt === "validate" ? true : present("canonical") || present("projection"),
            ),
          getConfiguredSource: () =>
            Effect.succeed(
              present("settings") ? Option.some("@acme/skills/review") : Option.none(),
            ),
          materializeUninstall: () =>
            Effect.gen(function* () {
              yield* remove("canonical");
              yield* remove("projection");
              if (failureAt === "materialize") return yield* fail();
              return NO_FACTS;
            }),
          materializeRetained: () => Effect.succeed(NO_FACTS),
          withdrawnResolutionKeys: ({ target }) => Effect.succeed([target.name]),
        } satisfies UninstallMaterialization<
          SkillExtensionTarget,
          void,
          ExtensionManagerFailure,
          ManagerRequirements
        >;
        const operation = buildUninstallOperation<
          SkillExtensionTarget,
          void,
          ExtensionManagerFailure,
          ManagerRequirements
        >(
          manager,
          { isRequiredByInstalledPack: () => Effect.succeed(false) },
          { target: { type: "skill", name: "review" }, toStepFailure },
        );
        if (operation.readiness === "error") throw new Error(operation.errorMessage);

        yield* Effect.flip(grounded(operation.run, writes));

        expect({
          canonical: present("canonical"),
          projection: present("projection"),
          settings: present("settings"),
          lock: present("lock"),
        }).toEqual({
          canonical: true,
          projection: true,
          settings: true,
          lock: true,
        });
      }),
  );

  it.effect("removes configured projections without canonical artifacts", () =>
    Effect.gen(function* () {
      let configured = true;
      let projected = true;
      const materializeUninstall = vi.fn(() =>
        Effect.sync(() => {
          projected = false;
        }).pipe(Effect.as(NO_FACTS)),
      );
      const writes: RecipeWriteFaults = {
        removeEntry: () =>
          Effect.sync(() => {
            configured = false;
          }),
      };
      const manager = {
        isInstalled: () => Effect.succeed(false),
        getConfiguredSource: () =>
          Effect.succeed(configured ? Option.some("workspace:@acme/skills/review") : Option.none()),
        materializeUninstall,
        materializeRetained: () => Effect.succeed(NO_FACTS),
        withdrawnResolutionKeys: ({ target }) => Effect.succeed([target.name]),
      } satisfies UninstallMaterialization<
        SkillExtensionTarget,
        void,
        ExtensionManagerFailure,
        ManagerRequirements
      >;
      const operation = buildUninstallOperation<
        SkillExtensionTarget,
        void,
        ExtensionManagerFailure,
        ManagerRequirements
      >(
        manager,
        { isRequiredByInstalledPack: () => Effect.succeed(false) },
        { target: { type: "skill", name: "review" }, toStepFailure },
      );
      if (operation.readiness === "error") {
        throw new Error(operation.errorMessage);
      }

      yield* grounded(operation.run, writes);

      expect(materializeUninstall).toHaveBeenCalledWith({
        target: { type: "skill", name: "review" },
        nativeCleanup: "selected",
      });
      expect(projected).toBe(false);
      expect(configured).toBe(false);
    }),
  );
});
