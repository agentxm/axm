import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { NativePlatformTest } from "../../locations/testing.js";
import { resolveNativeReferent } from "../../locations/index.js";
import { readCompetingMcpEntries } from "./competing-entries.js";
import { readNativeMcpConfig } from "./native-config.js";
import * as Result from "effect/Result";
import { resolveConfiguredMcpTargetAdmissions } from "./targeting.js";

it.effect("keeps a distinct interpreted container of the same file competing", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    const target = path.join(root, "native.json");
    yield* fs.writeFileString(
      target,
      '{"mcpServers":{"context":{"command":"owned"}},"other":{"context":{"command":"foreign"}}}',
    );
    const competing = yield* readCompetingMcpEntries({
      agentId: "cursor",
      workspaceRoot: root,
      target: { path: target, scope: "project", format: "json", attribution: "agent" },
      serversPath: ["mcpServers"],
      locations: [{ path: target, format: "json", serversPath: ["other"] }],
    });
    expect(competing).toHaveLength(1);
    expect(competing[0]).toMatchObject({ name: "context", blocks: true });
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect.each(["primary", "secondary"] as const)(
  "reports entries read from a replaced %s configuration route",
  (route) =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const primary = path.join(root, ".mcp.json"),
        directory = path.join(root, ".github"),
        secondary = path.join(directory, "mcp.json"),
        different = path.join(root, "alternate.json");
      yield* fs.makeDirectory(directory);
      yield* fs.writeFileString(primary, '{"mcpServers":{"first":{"command":"first"}}}');
      yield* fs.writeFileString(different, '{"mcpServers":{"second":{"command":"second"}}}');
      yield* fs.symlink(primary, secondary);
      const changing = route === "primary" ? primary : secondary;
      let redirected = false;
      const host: FileSystem.FileSystem = {
        ...fs,
        readFileString: (file, encoding) =>
          Effect.gen(function* () {
            if (file === changing && !redirected) {
              redirected = true;
              yield* fs.remove(changing);
              yield* fs.symlink(different, changing);
            }
            return yield* fs.readFileString(file, encoding);
          }),
      };
      const result = yield* resolveConfiguredMcpTargetAdmissions({
        agentIds: ["github-copilot-cli"],
        scope: "project",
        workspaceRoot: root,
        nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
      }).pipe(Effect.provideService(FileSystem.FileSystem, host));
      expect(redirected).toBe(true);
      const group = result.groups.find((g) => g.path === primary);
      expect(group?.competingEntries?.map(({ name }) => name)).toContain("second");
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);

it.effect("an empty server container needs physical matching only for a second grammar", () =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
    const file = path.join(root, "config.json");
    let resolutions = 0;
    const select = (format: "json" | "jsonc") =>
      readCompetingMcpEntries(
        {
          agentId: "cursor",
          workspaceRoot: root,
          target: { path: file, scope: "project", format: "json", attribution: "agent" },
          serversPath: ["mcpServers"],
          locations: [{ path: file, format, serversPath: ["mcpServers"] }],
        },
        {
          read: readNativeMcpConfig,
          referent: (target) =>
            resolveNativeReferent(target).pipe(
              Effect.tap(() =>
                Effect.sync(() => {
                  resolutions++;
                }),
              ),
            ),
        },
      );
    yield* fs.writeFileString(file, '{"unrelated":true,"mcpServers":{}}');
    expect(yield* select("json")).toEqual([]);
    expect(resolutions).toBe(0);
    yield* fs.writeFileString(file, '{/* comment */ "mcpServers":{}}');
    expect(Result.isFailure(yield* Effect.result(select("jsonc")))).toBe(true);
    expect(resolutions).toBe(1);
  }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
