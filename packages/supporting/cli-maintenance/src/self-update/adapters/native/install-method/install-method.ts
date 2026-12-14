/**
 * Install ownership detection for AXM.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import {
  Script,
  Homebrew,
  methodName,
  Unknown,
  InstallMethodLiteral,
  type InstallMethodType,
} from "../../../domain/index.js";

import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Context from "effect/Context";

import {
  readFileStringIfPresent,
  resolveUserAxmHomePure,
  resolveUserHome,
} from "@agentxm/host-primitives";

const InstallMetaSchema = Schema.Struct({
  schemaVersion: Schema.Literal(2),
  method: InstallMethodLiteral,
  executablePath: Schema.optional(Schema.String),
});
type DetectionMeta = typeof InstallMetaSchema.Type;

const decodeInstallMetaFromJsonString = Schema.decodeUnknownEffect(
  Schema.fromJsonString(InstallMetaSchema),
);

export interface InstallMethodService {
  readonly detect: () => Effect.Effect<InstallMethodType>;
}

export class InstallMethod extends Context.Service<InstallMethod, InstallMethodService>()(
  "@agentxm/cli-maintenance/self-update/adapters/native/install-method/install-method/InstallMethod",
) {}

export interface InstallMethodInputs {
  readonly execPath: string;
  readonly invocationPaths?: ReadonlyArray<string>;
  readonly homeDir: string;
  readonly platform: string;
}

const normalizedPath = (value: string): string => value.replace(/\\/gu, "/");

const withoutWindowsNamespace = (value: string): string => {
  const lower = value.toLowerCase();
  if (lower.startsWith("//?/unc/")) return `//${value.slice(8)}`;
  return lower.startsWith("//?/") ? value.slice(4) : value;
};

const comparablePath = (value: string, platform: string): string => {
  const normalized = (
    platform === "win32" ? withoutWindowsNamespace(normalizedPath(value)) : normalizedPath(value)
  ).replace(/\/+$/u, "");
  return platform === "win32" ? normalized.toLowerCase() : normalized;
};

const isWithinDirectory = (value: string, directory: string, platform: string): boolean =>
  comparablePath(value, platform).startsWith(`${comparablePath(directory, platform)}/`);

const directMethod = (
  inputs: InstallMethodInputs,
  executablePaths: ReadonlyArray<{
    readonly path: string;
    readonly realPath: string;
  }>,
  scriptBinPath: string,
  realScriptBinPath: string,
): InstallMethodType | null => {
  for (const executable of executablePaths) {
    if (isWithinDirectory(executable.path, scriptBinPath, inputs.platform)) {
      return new Script({
        execPath: executable.path,
        detectionSource: "executable-path",
        evidence: [`executable:${executable.path}`],
        confidence: "high",
      });
    }
  }

  for (const executable of executablePaths) {
    if (isWithinDirectory(executable.realPath, realScriptBinPath, inputs.platform)) {
      return new Script({
        execPath: executable.realPath,
        detectionSource: "resolved-executable-path",
        evidence: [`resolved-executable:${executable.realPath}`],
        confidence: "high",
      });
    }
  }

  for (const executable of executablePaths) {
    if (normalizedPath(executable.realPath).includes("/Cellar/")) {
      return new Homebrew({
        execPath: executable.realPath,
        detectionSource:
          executable.realPath === executable.path ? "executable-path" : "resolved-executable-path",
        evidence: [`resolved-executable:${executable.realPath}`],
        confidence: "high",
      });
    }
  }
  return null;
};

type InstallMetaRead =
  | { readonly status: "found"; readonly value: DetectionMeta }
  | { readonly status: "missing" | "unreadable" | "invalid" };

const readInstallMeta = (fs: FileSystem.FileSystem, metaPath: string) =>
  Effect.gen(function* () {
    const read = yield* readFileStringIfPresent(fs, metaPath).pipe(Effect.option);
    if (Option.isNone(read)) return { status: "unreadable" } satisfies InstallMetaRead;
    const content = read.value;
    if (Option.isNone(content)) return { status: "missing" } satisfies InstallMetaRead;

    return yield* decodeInstallMetaFromJsonString(content.value).pipe(
      Effect.map((value) => ({ status: "found", value }) satisfies InstallMetaRead),
      Effect.catch(() => Effect.succeed({ status: "invalid" } satisfies InstallMetaRead)),
    );
  });

const conflicting = (evidence: ReadonlyArray<string>): Unknown =>
  new Unknown({
    reason: "conflicting",
    detectionSource: "conflicting",
    evidence,
    confidence: "low",
  });

export const detectFromInputs = (inputs: InstallMethodInputs) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const distinctExecutablePaths = [inputs.execPath, ...(inputs.invocationPaths ?? [])].filter(
      (value, index, values) => values.indexOf(value) === index,
    );
    const executablePaths = yield* Effect.forEach(distinctExecutablePaths, (execPath) =>
      fs.realPath(execPath).pipe(
        Effect.catch(() => Effect.succeed(execPath)),
        Effect.map((realPath) => ({ path: execPath, realPath })),
      ),
    );
    // A package installation never inherits script metadata, a parent npm
    // user agent, or the owner of a different installation. A shared store
    // location alone is insufficient to distinguish global and local installs.
    if (
      executablePaths.some(({ path, realPath }) =>
        [path, realPath].some((file) =>
          comparablePath(file, inputs.platform).includes("/node_modules/"),
        ),
      )
    ) {
      const launcher = executablePaths.find(({ realPath }) =>
        comparablePath(realPath, inputs.platform).endsWith(
          "/node_modules/axm.sh/dist/src/npm-launcher.js",
        ),
      );
      return new Unknown({
        reason: "ambiguous",
        detectionSource: "package-layout",
        evidence: ["package-layout:node_modules"],
        confidence: "low",
        ...(launcher === undefined ? {} : { launcher }),
      });
    }
    const userAxmHome = resolveUserAxmHomePure(path.join, inputs.homeDir);
    const scriptBinPath = path.join(userAxmHome, "bin");
    const realScriptBinPath = yield* fs
      .realPath(scriptBinPath)
      .pipe(Effect.catch(() => Effect.succeed(scriptBinPath)));
    const direct = directMethod(inputs, executablePaths, scriptBinPath, realScriptBinPath);
    const metaPath = path.join(userAxmHome, "install-meta.json");
    const meta = yield* readInstallMeta(fs, metaPath);
    if (meta.status === "found") {
      const { method, executablePath } = meta.value;
      const evidence = [`install-metadata:${method}`];
      if (direct !== null && methodName(direct) !== method) {
        return conflicting([...(direct.evidence ?? []), ...evidence]);
      }
      if (direct === null) {
        const fields = {
          detectionSource: "install-metadata" as const,
          evidence,
          confidence: "medium" as const,
          execPath: executablePath ?? inputs.execPath,
          ...(executablePath === undefined ? {} : { managerOwnedExecutable: executablePath }),
        };
        if (method === "script") return new Script(fields);
        if (method === "homebrew") return new Homebrew(fields);
      }
    }
    if (direct !== null) return direct;

    return new Unknown({
      reason: "unknown",
      detectionSource: "unknown",
      evidence: ["executable-path:miss", `install-metadata:${meta.status}`],
      confidence: "low",
    });
  });

export const InstallMethodLive = Layer.effect(
  InstallMethod,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const pathService = yield* Path.Path;
    const platform = yield* Effect.sync(() => process.platform);
    const argvExecutable = process.argv[0];
    const inputs: InstallMethodInputs = {
      execPath: process.execPath,
      invocationPaths:
        argvExecutable === undefined ? [process.argv0] : [process.argv0, argvExecutable],
      homeDir: yield* resolveUserHome(),
      platform,
    };
    return {
      detect: () =>
        detectFromInputs(inputs).pipe(
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, pathService),
        ),
    } satisfies InstallMethodService;
  }),
);
