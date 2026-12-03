import { RegistryContextTest, RegistryClientFactoryTest } from "@agentxm/registry-client/testing";
import { makeArtifactHttpClientLayer } from "../runtime.js";
import {
  WorkspaceFileWriteLocksLive,
  WorkspaceTransactionScopesLive,
} from "@agentxm/workspace-kernel/settlement/live";
// Raw node:fs/node:os/node:path is the repo-wide convention for test fixtures.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import { rootCommand } from "../app.js";
import { AppError } from "../app-error/index.js";
import { ScopedRoutesLive } from "./shared/scoped-command.js";
import * as Layer from "effect/Layer";
import * as FetchHttpClient from "effect/http/FetchHttpClient";

import { afterEach, beforeEach } from "vitest";
import { AgentExecutableResolver } from "@agentxm/workspace-kernel/agent-adapters";
import { makeTestScreen } from "../test-support/test-screen.js";
import { TestFlagsLayer } from "../cli-flags/index.js";
import { BundledAxmSkillAssetLive } from "../cli-runtime/index.js";
import { WorkspaceInitializationInteractionTest } from "@agentxm/workspace-features/configuration/testing";
import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { ExecutionDirectory } from "../execution-directory.js";
import { AXM_SKILL_JSON, AXM_SKILL_SOURCE_FILES } from "../__generated__/bundled-axm-skill.js";
import { handleSetup } from "./setup.js";

const bundledSkillRoot = (): string =>
  path.join(process.cwd(), "agent_extensions", "registry.agentxm.ai", "@agentxm", "skills", "axm");

const makeSetupTestContext = (opts?: {
  readonly flags?: { nonInteractive?: boolean };
  readonly confirmSetup?: boolean;
  readonly syncInstructions?: boolean;
}) => {
  const renderer = makeTestScreen();
  const syncInstructionsOverride = opts?.syncInstructions;
  const workspaceInitInteraction = WorkspaceInitializationInteractionTest({
    ...(opts?.confirmSetup === undefined
      ? {}
      : { confirmSetupPlan: () => Effect.succeed(opts.confirmSetup ?? true) }),
    ...(syncInstructionsOverride === undefined
      ? {}
      : { confirmInstructionSync: () => Effect.succeed(syncInstructionsOverride) }),
  });
  const configuration = ConfigProvider.layer(
    ConfigProvider.fromEnvRecord(
      {
        ...process.env,
        // Keep user configuration inside the fixture, including on hosted runners.
        XDG_CONFIG_HOME: path.join(process.env["HOME"] ?? os.homedir(), ".config"),
      },
      { preserveEmptyStrings: true },
    ),
  );
  const layer = Layer.mergeAll(
    Layer.provideMerge(WorkspaceFileWriteLocksLive, NativePlatformTest),
    makeArtifactHttpClientLayer(globalThis.fetch),
    FetchHttpClient.layer,
    Layer.provide(RegistryClientFactoryTest(FetchHttpClient.layer), NativePlatformTest),
    Layer.provide(WorkspaceTransactionScopesLive, NativePlatformTest),
    // Setup applies the bundled official skill inside the initialization
    // closure, through the same asset layer the executable composes.
    BundledAxmSkillAssetLive,
    renderer.layer,
    workspaceInitInteraction.layer,
    TestFlagsLayer(opts?.flags),
    Layer.succeed(ExecutionDirectory, { path: decodeAbsolutePathSync(process.cwd()) }),
    RegistryContextTest("https://registry.invalid"),
    Layer.succeed(AgentExecutableResolver, {
      exists: () => Effect.succeed(false),
    }),
    ScopedRoutesLive(rootCommand),
  ).pipe(Layer.provideMerge(configuration));

  return {
    provide: Effect.provide(layer),
    bundledSkillInstalled: (): boolean =>
      fs.existsSync(path.join(bundledSkillRoot(), "skill.json")),
    promptState: workspaceInitInteraction.state,
  };
};

describe("setup.handler", () => {
  let tempDir: string;
  let homeDir: string;
  let originalCwd: string;
  let originalHome: string | undefined;

  beforeEach(() => {
    originalCwd = process.cwd();
    originalHome = process.env["HOME"];
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "setup-handler-test-"));
    homeDir = path.join(tempDir, "home");
    fs.mkdirSync(homeDir, { recursive: true });
    process.chdir(tempDir);
    process.env["HOME"] = homeDir;
  });

  afterEach(() => {
    process.chdir(originalCwd);
    if (originalHome === undefined) {
      delete process.env["HOME"];
    } else {
      process.env["HOME"] = originalHome;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("materializes the bundled AXM skill byte for byte from the executable asset", () => {
    const { provide } = makeSetupTestContext();

    return provide(
      Effect.gen(function* () {
        yield* handleSetup({ scope: "project", agents: ["claude-code"] });

        expect(
          JSON.parse(fs.readFileSync(path.join(bundledSkillRoot(), "skill.json"), "utf-8")),
        ).toEqual(JSON.parse(AXM_SKILL_JSON));
        for (const sourceFile of AXM_SKILL_SOURCE_FILES) {
          expect(fs.readFileSync(path.join(bundledSkillRoot(), "src", sourceFile.path))).toEqual(
            Buffer.from(sourceFile.base64, "base64"),
          );
        }
      }),
    );
  });

  it.effect("preserves existing gitignore content and newline style when adding entries", () => {
    const { provide } = makeSetupTestContext({
      flags: { nonInteractive: false },
      syncInstructions: false,
    });

    return provide(
      Effect.gen(function* () {
        fs.mkdirSync(path.join(tempDir, ".git"));
        const gitignorePath = path.join(tempDir, ".gitignore");
        fs.writeFileSync(gitignorePath, "existing\r\n");

        yield* handleSetup({ scope: "project", agents: ["claude-code"] });

        expect(fs.readFileSync(gitignorePath, "utf-8")).toBe(
          "existing\r\n/.axm/\r\n*.axm-staging/\r\n*.axm-backup/\r\n",
        );
      }),
    );
  });

  it.effect("leaves project setup untouched when interactive confirmation is declined", () => {
    const { provide, bundledSkillInstalled, promptState } = makeSetupTestContext({
      flags: { nonInteractive: false },
      confirmSetup: false,
    });

    return provide(
      Effect.gen(function* () {
        yield* handleSetup({ scope: "project" });

        expect(promptState.confirmSetupPlanCalls).toHaveLength(1);
        expect(bundledSkillInstalled()).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "axm.json"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, ".axm"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "AGENTS.md"))).toBe(false);
      }),
    );
  });

  it.effect("rolls back first-time setup when bundled skill installation fails", () => {
    const { provide } = makeSetupTestContext({
      flags: { nonInteractive: true },
    });

    return provide(
      Effect.gen(function* () {
        // The canonical package's parent directory cannot be written, so
        // the bundled skill cannot be materialized: a real failure of the
        // step setup applies inside its initialization closure.
        const canonicalParent = path.dirname(bundledSkillRoot());
        fs.mkdirSync(canonicalParent, { recursive: true });
        fs.chmodSync(canonicalParent, 0o555);

        const settled = yield* handleSetup({
          scope: "project",
          agents: ["claude-code"],
        }).pipe(Effect.exit);
        fs.chmodSync(canonicalParent, 0o755);

        expect(settled._tag).toBe("Failure");
        expect(fs.existsSync(path.join(tempDir, ".axm"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "axm.json"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "axm.lock"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "AGENTS.md"))).toBe(false);
        expect(fs.existsSync(path.join(tempDir, "CLAUDE.md"))).toBe(false);
      }),
    );
  });

  it.effect("fails when the existing settings file is invalid JSON", () => {
    const { provide } = makeSetupTestContext();

    return provide(
      Effect.gen(function* () {
        fs.writeFileSync(path.join(tempDir, "axm.json"), "not valid json {{{");
        fs.writeFileSync(path.join(tempDir, "axm.lock"), "version = 1\n");

        const error = yield* handleSetup({ scope: "project" }).pipe(Effect.flip);
        expect(error).toBeInstanceOf(AppError);
        expect(fs.readFileSync(path.join(tempDir, "axm.json"), "utf-8")).toBe("not valid json {{{");
      }),
    );
  });
});
