import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import {
  nativePackageReferences,
  inspectNativePackageReferences,
  withNativePackageReferenceReadView,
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
  it.effect("probes every path live again in each inspection sharing one read view", () =>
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
      const { first, second } = yield* withNativePackageReferenceReadView(
        Effect.gen(function* () {
          const first = yield* inspect;
          // The candidate now resolves into the package although its native config is unchanged.
          yield* fs.remove(candidate);
          yield* fs.symlink(path.join(packageRoot, "server.js"), candidate);
          return { first, second: yield* inspect };
        }),
      );
      expect(first).toEqual([]);
      expect(second).toEqual([
        expect.objectContaining({ path: file, evidence: "possible-reference" }),
      ]);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );
});
