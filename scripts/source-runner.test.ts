import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { createProjectGraphAsync } from "nx/src/devkit-exports";
import { runScriptCommand } from "./command-output.js";

const read = (filePath: string): string => readFileSync(filePath, "utf8");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isStringArray = (value: unknown): value is ReadonlyArray<string> =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

const readObject = (filePath: string): Record<string, unknown> => {
  const value: unknown = JSON.parse(read(filePath));
  if (!isRecord(value)) throw new Error(`${filePath} must contain a JSON object.`);
  return value;
};

const topLevelProcessEnv = (): NodeJS.ProcessEnv =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      ([name]) => !/^(?:npm_|pnpm_)/iu.test(name) && name !== "INIT_CWD",
    ),
  );

describe("source runner", () => {
  it("maps every publishable runtime package export to workspace source", async () => {
    let checkedExports = 0;
    let checkedPackages = 0;
    const graph = await createProjectGraphAsync({ exitOnError: false });

    for (const project of Object.values(graph.nodes)) {
      const packageRoot = project.data.root;
      const manifestPath = path.join(packageRoot, "package.json");
      if (!existsSync(manifestPath)) continue;

      const manifest = readObject(manifestPath);
      const packageName = manifest["name"];
      const files = manifest["files"];
      if (
        typeof packageName !== "string" ||
        !packageName.startsWith("@agentxm/") ||
        !isStringArray(files) ||
        !files.includes("dist/src/")
      ) {
        continue;
      }

      const packageExports = manifest["exports"];
      if (!isRecord(packageExports)) {
        throw new Error(`${manifestPath} must declare package exports.`);
      }
      checkedPackages += 1;

      for (const [subpath, exportTarget] of Object.entries(packageExports)) {
        if (!isRecord(exportTarget)) continue;

        const defaultTarget = exportTarget["default"];
        if (
          typeof defaultTarget !== "string" ||
          !defaultTarget.startsWith("./dist/src/") ||
          !defaultTarget.endsWith(".js")
        ) {
          continue;
        }

        const expectedSourceTarget = defaultTarget
          .replace("./dist/src/", "./src/")
          .replace(/\.js$/u, ".ts");
        const message = `${packageName} ${subpath}`;

        expect(Object.keys(exportTarget), message).toEqual(["types", "axm-source", "default"]);
        expect(exportTarget["axm-source"], message).toBe(expectedSourceTarget);
        expect(existsSync(path.join(packageRoot, expectedSourceTarget)), message).toBe(true);
        checkedExports += 1;
      }
    }

    expect(checkedPackages).toBeGreaterThan(0);
    expect(checkedExports).toBeGreaterThan(0);
  });

  it.live(
    "fails concurrent unprepared commands before dependency mutation",
    () =>
      Effect.gen(function* () {
        expect(read("pnpm-workspace.yaml")).toMatch(/^verifyDepsBeforeRun: error$/mu);

        const fs = yield* FileSystem.FileSystem;
        const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
        const fixtureRoot = yield* fs.makeTempDirectoryScoped({
          prefix: "axm-unprepared-workspace-",
        });
        yield* fs.writeFileString(
          path.join(fixtureRoot, "package.json"),
          `${JSON.stringify(
            {
              scripts: {
                probe: `node -e "require('node:fs').writeFileSync('ran', 'yes')"`,
              },
              dependencies: { semver: "7.7.2" },
            },
            undefined,
            2,
          )}\n`,
        );
        yield* fs.writeFileString(
          path.join(fixtureRoot, "pnpm-workspace.yaml"),
          "verifyDepsBeforeRun: error\n",
        );

        const options = {
          cwd: fixtureRoot,
          extendEnv: false,
          env: {
            ...topLevelProcessEnv(),
            CI: "true",
            NX_DEFAULT_OUTPUT_STYLE: "static",
            NX_TASKS_RUNNER_DYNAMIC_OUTPUT: "false",
            NX_TUI: "false",
          },
        };
        const probe =
          process.platform === "win32"
            ? ChildProcess.make("pnpm.cmd run probe", { ...options, shell: true })
            : ChildProcess.make("pnpm", ["run", "probe"], options);
        const results = yield* Effect.all(
          Array.from({ length: 5 }, () => runScriptCommand(spawner, probe, 1024 * 1024)),
          { concurrency: 5 },
        ).pipe(Effect.timeout("20 seconds"));
        for (const { status, stdout, stderr } of results) {
          expect(status._tag).toBe("Exited");
          if (status._tag === "Exited") expect(status.code).not.toBe(0);
          const output = stdout + stderr;
          expect(output).toContain("ERR_PNPM_VERIFY_DEPS_BEFORE_RUN");
          expect(output).toContain('Run "pnpm install"');
        }
        expect(yield* fs.exists(path.join(fixtureRoot, "node_modules"))).toBe(false);
        expect(yield* fs.exists(path.join(fixtureRoot, "ran"))).toBe(false);
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    30_000,
  );
});
