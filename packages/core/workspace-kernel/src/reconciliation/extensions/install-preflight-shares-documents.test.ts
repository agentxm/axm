/**
 * The install step's write-free preflight ends before its transaction, which
 * reads the workspace documents afresh: a settings edit made after the
 * preflight survives the transaction's writes.
 */
import * as nodeFs from "node:fs";
import * as nodeOs from "node:os";
import * as nodePath from "node:path";
import { describe, expect, it } from "@effect/vitest";
import { afterEach, beforeEach } from "vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import { RegistryTransportTest } from "@agentxm/registry-client/testing";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { HookConfigurationValues } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import { SettingsWriter } from "../../workspace-state/index.js";
import type { RegistryRuleRef } from "@agentxm/extension-model/unstable/extensions/refs/rule";
import { NativeEntryRemovalLive } from "../../locations/live.js";
import { NativeWriteAuthorityPermissive } from "../../agent-adapters/testing.js";
import { FootprintRecorderTest } from "../../planning/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceTransactionScopeTest } from "../../settlement/testing.js";
import { StepFailure } from "../../operations/index.js";
import type {
  ExtensionManagerFailure,
  InstallMaterialization,
  ManagerRequirements,
} from "../../materialization/index.js";
import { exactVersion, extensionName, handle } from "../../workspace-state/testing.js";
import { recipeWorkspace } from "../test-helpers.js";
import { buildInstallOperation, type CallerStepFailure } from "./operations.js";

let root: string;

beforeEach(() => {
  root = nodeFs.realpathSync(nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "axm-install-")));
  nodeFs.writeFileSync(
    nodePath.join(root, "axm.json"),
    `${JSON.stringify({ owner: "@acme", agents: [] })}\n`,
  );
  nodeFs.writeFileSync(nodePath.join(root, "axm.lock"), "version = 1\n");
});

afterEach(() => {
  nodeFs.rmSync(root, { recursive: true, force: true });
});

const toStepFailure = (failure: CallerStepFailure<ExtensionManagerFailure>): StepFailure =>
  new StepFailure({ category: "internal", detail: String(failure) });

const registrySource = {
  type: "registry",
  name: "agentxm",
  location: decodeRegistryEndpointSync("https://registry.agentxm.ai"),
  owner: Option.some(handle("@acme")),
} as const;

const registryDetails = {
  refType: "registry",
  publisherBindingId: "hbnd_test",
  source: registrySource,
  owner: handle("@acme"),
  name: extensionName("review"),
  version: exactVersion("1.0.0"),
  integrity: Option.none(),
  packages: [],
} as const;

const ruleRef: RegistryRuleRef = {
  type: "rule",
  ...registryDetails,
  rule: { name: extensionName("review") },
};

const platform = Layer.mergeAll(WorkspaceFileWriteLocksLive, NativeEntryRemovalLive).pipe(
  Layer.provideMerge(NodeServices.layer),
);

const workspace = () =>
  Layer.provideMerge(
    recipeWorkspace(root),
    Layer.mergeAll(
      WorkspaceTransactionScopeTest({
        workspaceDir: nodePath.join(root, ".axm"),
        settingsPath: nodePath.join(root, "axm.json"),
        lockPath: nodePath.join(root, "axm.lock"),
      }),
      NativeWriteAuthorityPermissive,
      FootprintRecorderTest,
      RegistryTransportTest(FetchHttpClient.layer),
    ).pipe(Layer.provideMerge(platform)),
  );

/**
 * Install `ref` with a stub manager into the fixture workspace, running
 * `afterPreflight` when the step first asks whether the target is installed:
 * after its preflight and before its transaction opens.
 */
const installAfterPreflight = (
  ref: ExtensionRef,
  afterPreflight: () => void,
  configuration?: HookConfigurationValues,
  declare = true,
) =>
  Effect.gen(function* () {
    let preflightEnded = false;
    const manager = {
      // Absent before the transaction, present when its postcondition checks.
      isInstalled: () =>
        Effect.sync(() => {
          if (preflightEnded) return true;
          preflightEnded = true;
          afterPreflight();
          return false;
        }),
      materializeInstall: () => Effect.void,
      acceptedResolution: () => Effect.succeed(Option.none()),
    } satisfies InstallMaterialization<
      ExtensionRef,
      void,
      ExtensionManagerFailure,
      ManagerRequirements
    >;
    const step = buildInstallOperation<
      ExtensionRef,
      void,
      ExtensionManagerFailure,
      ManagerRequirements
    >(manager, {
      ref,
      ...(declare
        ? { declaration: { name: extensionName("review"), versionRange: Option.none() } }
        : {}),
      ...(configuration === undefined ? {} : { hookConfiguration: configuration }),
      toStepFailure,
    });
    if (step.readiness === "error") throw new Error(step.errorMessage);
    const result = yield* step.run;
    expect(result.result).toBe("success");
  });

describe("install step preflight", () => {
  it.effect("preserves a settings edit made after the preflight through fresh writes", () =>
    Effect.gen(function* () {
      const settingsPath = nodePath.join(root, "axm.json");
      yield* installAfterPreflight(ruleRef, () => {
        const current: unknown = JSON.parse(nodeFs.readFileSync(settingsPath, "utf-8"));
        if (typeof current !== "object" || current === null) throw new Error("Expected settings");
        const edited = { $schema: "https://example.com/settings.json", ...current };
        nodeFs.writeFileSync(settingsPath, `${JSON.stringify(edited, null, 2)}\n`);
      });
      const settings: unknown = JSON.parse(nodeFs.readFileSync(settingsPath, "utf-8"));
      expect(settings).toMatchObject({
        $schema: "https://example.com/settings.json",
        owner: "@acme",
        rules: { review: "workspace" },
      });
    }).pipe(Effect.provide(workspace())),
  );
});

it.effect.each([true, false] as const)(
  "Hook installation commits its selected preferences in one settings edit, direct declaration: %s",
  (declare) =>
    Effect.gen(function* () {
      const ref: ExtensionRef = {
        type: "hook",
        ...registryDetails,
        hook: { name: extensionName("review") },
      };
      const real = yield* SettingsWriter;
      let writes = 0,
        lastPreference = true;
      yield* installAfterPreflight(ref, () => undefined, { label: "selected" }, declare).pipe(
        Effect.provideService(SettingsWriter, {
          ...real,
          setEntry: (type, name, entry, options) =>
            Effect.gen(function* () {
              writes++;
              lastPreference = !lastPreference;
              yield* real.setEntry("hook", name, (current) =>
                Effect.succeed({
                  ...(current ?? { kind: "configuration" as const }),
                  enabled: lastPreference,
                }),
              );
              return yield* real.setEntry(type, name, entry, options);
            }),
        }),
      );
      const settings: unknown = JSON.parse(
        nodeFs.readFileSync(nodePath.join(root, "axm.json"), "utf8"),
      );
      expect(settings).toEqual({
        owner: "@acme",
        agents: [],
        hooks: {
          review: {
            ...(declare ? { source: "workspace" } : {}),
            enabled: lastPreference,
            configuration: { label: "selected" },
          },
        },
      });
      expect(writes).toBe(1);
    }).pipe(Effect.provide(workspace())),
);
