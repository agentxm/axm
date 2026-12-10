import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { WorkspaceStateTest } from "../workspace-state/testing.js";
import { workspaceQuery } from "../workspace-state/index.js";
import { WorkspaceFileWriteLocksLive } from "../settlement/live.js";
import { NativePlatformTest } from "../locations/testing.js";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Layer from "effect/Layer";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import {
  nativePackageReferences,
  inspectNativePackageReferences,
} from "./native-package-references.js";

describe("retained executable references", () => {
  for (const relative of [".mcp.json", ".claude/settings.json"]) {
    it.effect(`refuses package-deletion evidence when ${relative} cannot be decoded`, () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const workspaceRoot = yield* fs.makeTempDirectoryScoped();
        const packageRoot = path.join(workspaceRoot, "agent_extensions/acme/server");
        const source = path.join(packageRoot, "server.js");
        yield* fs.makeDirectory(packageRoot, { recursive: true });
        yield* fs.writeFileString(source, "source remains intact");
        const file = path.join(workspaceRoot, relative);
        yield* fs.makeDirectory(path.dirname(file), { recursive: true });
        yield* fs.writeFileString(file, "{invalid");
        const error = yield* nativePackageReferences({
          workspaceRoot,
          packageRoot,
          scope: "project",
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
        }).pipe(Effect.flip);
        expect(error).toMatchObject({
          _tag: "ProjectionIoFailed",
          path: packageRoot,
          step: "inspect",
        });
        expect(yield* fs.readFileString(source)).toBe("source remains intact");
        expect(yield* fs.readFileString(file)).toBe("{invalid");
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    );
  }
  it.effect(
    "a fresh retirement guard finds a registration introduced under a previously absent native directory",
    () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const workspaceRoot = yield* fs.makeTempDirectoryScoped();
        const externalConfig = yield* fs.makeTempDirectoryScoped();
        const packageRoot = path.join(workspaceRoot, "hooks/audit");
        const parent = path.join(workspaceRoot, ".cursor");
        const file = path.join(parent, "mcp.json");
        let selected = 0;
        const inspect = nativePackageReferences({
          workspaceRoot,
          packageRoot,
          scope: "project",
          nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
        });
        const counted: FileSystem.FileSystem = {
          ...fs,
          exists: (target) =>
            fs.exists(target).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  if (target === file) selected++;
                }),
              ),
            ),
        };
        const guard = inspect.pipe(Effect.provideService(FileSystem.FileSystem, counted));
        expect(yield* guard).toEqual([]);
        expect(selected).toBe(0);

        yield* fs.writeFileString(
          path.join(externalConfig, "mcp.json"),
          JSON.stringify({
            mcpServers: { foreign: { command: "node", args: [path.join(packageRoot, "main.js")] } },
          }),
        );
        yield* fs.symlink(externalConfig, parent);
        expect(yield* guard).toEqual([file]);
        expect(selected).toBe(1);

        // An unreadable root cannot establish that a declared file beneath it is absent.
        const denied = PlatformError.systemError({
          _tag: "PermissionDenied",
          module: "FileSystem",
          method: "exists",
          pathOrDescriptor: file,
        });
        const restricted: FileSystem.FileSystem = {
          ...fs,
          readDirectory: (target, options) =>
            target === workspaceRoot ? Effect.fail(denied) : fs.readDirectory(target, options),
          exists: (target) => (target === file ? Effect.fail(denied) : fs.exists(target)),
        };
        const failure = yield* inspect.pipe(
          Effect.provideService(FileSystem.FileSystem, restricted),
          Effect.flip,
        );
        expect(failure).toMatchObject({ _tag: "ProjectionIoFailed", cause: denied });
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
  it.effect("keeps unconfigured readers and foreign keys in the package-deletion guard", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const workspaceRoot = yield* fs.makeTempDirectoryScoped();
      const packageRoot = path.join(workspaceRoot, "agent_extensions/acme/server");
      const file = path.join(workspaceRoot, ".mcp.json");
      const args = {
        workspaceRoot,
        packageRoot,
        scope: "project" as const,
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
      };
      yield* fs.writeFileString(
        file,
        JSON.stringify({
          mcpServers: {
            selected: { command: "node", args: [`${packageRoot}/server.js`] },
            unrelated: { command: "node", args: ["other.js"] },
          },
        }),
      );
      expect(yield* nativePackageReferences(args)).toEqual([file]);
      expect(
        yield* nativePackageReferences({
          ...args,
          withdrawal: { type: "mcp-server", name: "selected", agentIds: ["claude-code"] },
        }),
      ).toEqual([]);
      expect(
        yield* nativePackageReferences({
          ...args,
          withdrawal: { type: "mcp-server", name: "unrelated", agentIds: ["claude-code"] },
        }),
      ).toEqual([file]);
      expect(yield* fs.readFileString(file)).toContain("selected");
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("resolves executable aliases and preserves unsafe composed Hook references", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const workspaceRoot = yield* fs.makeTempDirectoryScoped();
      const packageRoot = path.join(workspaceRoot, "hooks/audit");
      yield* fs.makeDirectory(packageRoot, { recursive: true });
      yield* fs.writeFileString(path.join(packageRoot, "run.js"), "");
      yield* fs.symlink("hooks/audit/run.js", path.join(workspaceRoot, "alias.js"));
      const mcp = path.join(workspaceRoot, ".mcp.json");
      yield* fs.writeFileString(
        mcp,
        JSON.stringify({ mcpServers: { foreign: { command: "node", args: ["alias.js"] } } }),
      );
      const config = path.join(workspaceRoot, ".claude/settings.json");
      yield* fs.makeDirectory(path.dirname(config), { recursive: true });
      yield* fs.writeFileString(
        config,
        JSON.stringify({
          hooks: {
            Stop: [
              {
                hooks: [{ type: "command", command: `node "$(cat '${packageRoot}/run.js')"` }],
              },
            ],
          },
        }),
      );
      const args = {
        workspaceRoot,
        packageRoot,
        scope: "project" as const,
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
      };
      expect(
        yield* nativePackageReferences({
          ...args,
          withdrawal: { type: "hook", name: "audit", agentIds: ["claude-code"] },
        }),
      ).toEqual([config, mcp].sort());
      yield* fs.writeFileString(
        config,
        JSON.stringify({
          hooks: {
            Stop: [{ hooks: [{ type: "command", command: `node "$(cat 'hooks/audit/run.js')"` }] }],
          },
        }),
      );
      expect(
        yield* nativePackageReferences({
          ...args,
          withdrawal: { type: "hook", name: "audit", agentIds: ["claude-code"] },
        }),
      ).toEqual([config, mcp].sort());
      yield* fs.writeFileString(
        config,
        JSON.stringify({
          hooks: {
            Stop: [{ hooks: [{ type: "command", command: `node '${packageRoot}/run.js'` }] }],
          },
        }),
      );
      expect(
        yield* nativePackageReferences({
          ...args,
          withdrawal: { type: "hook", name: "audit", agentIds: ["claude-code"] },
        }),
      ).toEqual([mcp]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});

describe("native reference probes within one read view", () => {
  it.effect("probes a changed referent again after mutation retires the enclosing query", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const workspaceRoot = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const packageRoot = path.join(workspaceRoot, "agent_extensions/acme/server");
      const file = path.join(workspaceRoot, ".mcp.json");
      const candidate = path.join(workspaceRoot, "tools/server.js");
      yield* fs.makeDirectory(packageRoot, { recursive: true });
      yield* fs.makeDirectory(path.dirname(candidate), { recursive: true });
      yield* fs.writeFileString(candidate, "");
      yield* fs.writeFileString(path.join(packageRoot, "server.js"), "");
      yield* fs.writeFileString(
        file,
        JSON.stringify({ mcpServers: { other: { command: "node", args: ["tools/server.js"] } } }),
      );
      const inspect = inspectNativePackageReferences({
        workspaceRoot,
        packageRoot,
        scope: "project",
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
      });
      const state = WorkspaceStateTest({
        projectRoot: decodeAbsolutePathSync(workspaceRoot),
        scope: "project",
        allowUninitialized: true,
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromEnv({ env: { AXM_USER_HOME: path.join(workspaceRoot, "home") } }),
          ),
        ),
      );
      const { first, second } = yield* workspaceQuery(
        Effect.gen(function* () {
          const first = yield* inspect;
          // The candidate now resolves into the package although its native config is unchanged.
          const selected = yield* FileSystem.FileSystem;
          yield* selected.remove(candidate);
          yield* selected.symlink(path.join(packageRoot, "server.js"), candidate);
          return { first, second: yield* inspect };
        }),
      ).pipe(Effect.provide(state));
      expect(first).toEqual([]);
      expect(second).toEqual([
        expect.objectContaining({ path: file, evidence: "possible-reference" }),
      ]);
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
  );
});
