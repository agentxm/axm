import { pathToFileURL } from "node:url";
import type * as FileSystem from "effect/FileSystem";
import type * as Path from "effect/Path";
import * as Effect from "effect/Effect";
import { Npm, Pnpm, Unknown, Yarn, type InstallMethodType } from "../../../domain/index.js";
import type { makeCommandRunner } from "../subprocess/command-evidence.js";

const normalize = (value: string) => {
  const path = value.replace(/\\/gu, "/").replace(/\/+$/u, "");
  return process.platform === "win32" ? path.replace(/^\/\/\?\//u, "").toLowerCase() : path;
};

const entry = "axm.sh/dist/src/npm-launcher.js";

/** Match only a top-level global package. In pnpm 11+ the launcher can
 * be rooted at global/v11/<installation>/node_modules while its real path
 * and the executable both point into a shared content-addressable store. */
export const ownsLauncher = (
  manager: "npm" | "pnpm" | "yarn",
  root: string,
  launcher: { readonly path: string; readonly realPath: string },
  canonicalRoot: string = root,
) => {
  const original = normalize(launcher.path);
  const resolved = normalize(launcher.realPath);
  if (!resolved.endsWith(`/node_modules/${entry}`)) return false;
  // The same global directory can have a short Windows name or a symlinked
  // prefix. Compare both paths against the manager's own two spellings only.
  const prefixes = [normalize(root), normalize(canonicalRoot)].filter(Boolean);
  if (manager === "pnpm") {
    return prefixes.some((prefix) => {
      if (!original.startsWith(`${prefix}/`)) return false;
      const relative = original.slice(prefix.length + 1);
      return (
        relative === entry ||
        relative === `node_modules/${entry}` ||
        (/^[^/]+\/node_modules\/axm\.sh\/dist\/src\/npm-launcher\.js$/u.test(relative) &&
          !relative.startsWith("."))
      );
    });
  }
  const expected = prefixes.map((prefix) =>
    manager === "yarn" ? `${prefix}/node_modules/${entry}` : `${prefix}/${entry}`,
  );
  return (
    expected.includes(resolved) &&
    (!original.includes("/node_modules/") || expected.includes(original))
  );
};

export const inspectPackageManagerOwnership = (
  method: InstallMethodType,
  run: ReturnType<typeof makeCommandRunner>,
  workingDirectory: string,
  fs: FileSystem.FileSystem,
  path: Path.Path,
) =>
  Effect.gen(function* () {
    if (method._tag !== "Unknown" || method.reason !== "ambiguous" || !method.launcher) {
      return { method, commands: [] };
    }
    const launcher = method.launcher;
    const inspect = (manager: string, args: ReadonlyArray<string>) =>
      run("detection", manager, args, workingDirectory, { timeoutMs: 5_000 });
    const roots = yield* Effect.forEach(["npm", "pnpm", "yarn"] as const, (manager) =>
      Effect.gen(function* () {
        const query = yield* inspect(
          manager,
          manager === "yarn" ? ["global", "dir"] : ["root", "-g"],
        );
        const root = query.stdout.trim();
        const valid = query.exitCode === 0 && !query.outputTruncated && path.isAbsolute(root);
        const canonical = valid
          ? yield* fs.realPath(root).pipe(Effect.catch(() => Effect.succeed(root)))
          : "";
        return {
          manager,
          query,
          owned: valid && ownsLauncher(manager, root, launcher, canonical),
        };
      }),
    );
    const commands = roots.map(({ query }) => query);
    const matches = roots.filter(({ owned }) => owned).map(({ manager }) => manager);
    if (matches.length > 1) {
      return {
        method: new Unknown({
          reason: "conflicting",
          detectionSource: "conflicting",
          evidence: matches.map((manager) => `package-manager-query:${manager}`),
          confidence: "low",
        }),
        commands,
      };
    }

    const matchedManager = matches[0];
    if (matchedManager === undefined) return { method, commands };
    const bin = yield* inspect(
      matchedManager,
      matchedManager === "npm"
        ? ["prefix", "-g"]
        : matchedManager === "pnpm"
          ? ["bin", "-g"]
          : ["global", "bin"],
    );
    commands.push(bin);
    const directory = bin.stdout.trim();
    if (bin.exitCode !== 0 || bin.outputTruncated || !path.isAbsolute(directory))
      return { method, commands };
    const windows = process.platform === "win32";
    const fields = {
      importUrl: pathToFileURL(launcher.realPath).href,
      detectionSource: "package-manager-query" as const,
      evidence: [`package-manager-query:${matchedManager}`],
      confidence: "high" as const,
      managerOwnedExecutable: path.join(
        directory,
        matchedManager === "npm" && !windows ? "bin" : "",
        windows ? "axm.cmd" : "axm",
      ),
    };
    switch (matchedManager) {
      case "npm":
        return { method: new Npm(fields), commands };
      case "pnpm":
        return { method: new Pnpm(fields), commands };
      case "yarn": {
        const version = yield* run("detection", "yarn", ["--version"], workingDirectory, {
          timeoutMs: 5_000,
        });
        const majorText = version.stdout.trim().split(".")[0];
        const managerMajorVersion =
          version.exitCode === 0 &&
          !version.outputTruncated &&
          majorText !== undefined &&
          /^\d+$/u.test(majorText)
            ? Number(majorText)
            : undefined;
        return {
          method: new Yarn({
            ...fields,
            ...(managerMajorVersion === undefined ? {} : { managerMajorVersion }),
          }),
          commands: [...commands, version],
        };
      }
    }
  });
