import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { Homebrew, Npm } from "../domain/index.js";
import { applyPackageUpgrade } from "./apply-package-upgrade.js";
import type { CommandRecord } from "./evidence.js";
import type { InstallerAvailability } from "./execution-result.js";
import {
  InstallationRecorder,
  PackageInstaller,
  type PackageInstallationObservation,
  type PackageManagedInstallation,
} from "./package-installer.js";
import { UpgradeWorkingDirectory } from "./working-directory.js";

const localVersion = "1.0.0";
const targetVersion = "2.0.0";
const availability: InstallerAvailability = {
  state: "ready",
  observedVersion: targetVersion,
  details: [],
};

const installation = (version: string): PackageInstallationObservation => ({
  managerPath: "/installation/axm",
  managerVersion: version,
  pathVersion: version,
  commands: [],
  executables: [
    {
      role: "manager-owned",
      path: "/installation/axm",
      reportedVersion: version,
      exitCode: 0,
    },
    { role: "path-resolved", path: "/bin/axm", reportedVersion: version, exitCode: 0 },
  ],
});

/** An alternate installer supplies facts through the same application contract, without host or terminal services. */
const runApplication = (
  method: PackageManagedInstallation,
  observations: ReadonlyArray<PackageInstallationObservation>,
  failure?: string,
) =>
  Effect.gen(function* () {
    const calls = yield* Ref.make<ReadonlyArray<string>>([]);
    const inspectionIndex = yield* Ref.make(0);
    const recordCall = (call: string, directory: string) =>
      Effect.gen(function* () {
        expect(directory).toBe("/chosen-directory");
        yield* Ref.update(calls, (current) => [...current, call]);
      });
    const layer = Layer.mergeAll(
      Layer.succeed(UpgradeWorkingDirectory, { path: "/chosen-directory" }),
      Layer.succeed(PackageInstaller, {
        availability: (_method, _version, directory) =>
          recordCall("availability", directory).pipe(Effect.as({ availability, commands: [] })),
        prepareHomebrew: (_version, directory) =>
          recordCall("prepare-homebrew", directory).pipe(Effect.as({ availability, commands: [] })),
        inspect: (_method, phase, directory) =>
          Effect.gen(function* () {
            yield* recordCall(`inspect:${phase}`, directory);
            const index = yield* Ref.getAndUpdate(inspectionIndex, (value) => value + 1);
            const observed = observations[index];
            if (observed === undefined)
              return yield* Effect.die("Unexpected extra installation inspection");
            return observed;
          }),
        mutate: (_method, version, reinstall, directory) =>
          Effect.gen(function* () {
            expect(version).toBe(targetVersion);
            yield* recordCall(`mutate:${String(reinstall)}`, directory);
            const result: CommandRecord = {
              purpose: "delegation",
              executable: "alternate-installer",
              args: [version],
              executionState: "exited",
              exitCode: failure === undefined ? 0 : 1,
              stdout: "",
              stderr: failure ?? "",
              outputTruncated: false,
            };
            return {
              command: { executable: result.executable, args: result.args, shellRequired: false },
              result,
            };
          }),
      }),
      Layer.succeed(InstallationRecorder, {
        record: (_method, path) =>
          Effect.gen(function* () {
            expect(path).toBe("/installation/axm");
            yield* Ref.update(calls, (current) => [...current, "record"]);
          }),
      }),
    );
    const result = yield* applyPackageUpgrade({
      method,
      detectionCommands: [],
      relation: "upgrade-available",
      localVersion,
      targetVersion,
      reinstall: false,
    }).pipe(Effect.provide(layer));
    return { result, calls: yield* Ref.get(calls) };
  });

describe("package upgrade application without delivery or native adapters", () => {
  const homebrew = new Homebrew({ execPath: "/installation/axm" });

  it.effect("suggests checking npm's prefix before retrying a permission failure", () =>
    Effect.gen(function* () {
      const { result } = yield* runApplication(
        new Npm({ importUrl: "file:///installation/axm" }),
        [],
        "npm ERR! code EACCES",
      );
      expect(result.resultStatus).toBe("upgrade-incomplete");
      expect(result.recommendedCommand).toEqual({
        executable: "npm",
        args: ["config", "get", "prefix"],
        shellRequired: false,
      });
      expect(result.mutationState).toBe("unknown");
    }),
  );

  it.effect("recovers an unchanged Homebrew upgrade with one reinstall before recording", () =>
    Effect.gen(function* () {
      const { result, calls } = yield* runApplication(homebrew, [
        installation(localVersion),
        installation(localVersion),
        installation(targetVersion),
      ]);
      expect(calls).toEqual([
        "prepare-homebrew",
        "inspect:pre-mutation",
        "mutate:false",
        "inspect:post-primary",
        "mutate:true",
        "inspect:post-fallback",
        "record",
      ]);
      expect(result.resultStatus).toBe("upgraded");
    }),
  );
});
