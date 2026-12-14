import { readFileSync } from "node:fs";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as PlatformError from "effect/PlatformError";
import * as Ref from "effect/Ref";
import * as Sink from "effect/Sink";
import * as Stream from "effect/Stream";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { RELEASE_COHORT_TAG } from "./release-cohort.js";
import { makeReleaseSnapshot } from "./release-runtime.js";

const isRecord = (value: unknown): value is Record<PropertyKey, unknown> =>
  value != null && typeof value === "object";

const readJsonRecord = (path: string): Record<PropertyKey, unknown> => {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  if (!isRecord(parsed)) throw new Error(`Expected ${path} to contain a JSON object.`);
  return parsed;
};

const declaration = (name: string, tags: readonly string[] = ["release:cli"]) =>
  JSON.stringify({ name, tags });
const source = (name: string, dependencies: Record<string, string> = {}) =>
  JSON.stringify({ name, dependencies });
const working = {
  "apps/tool/project.json": declaration("tool", ["role:tooling"]),
  "packages/client/project.json": declaration("client"),
  "packages/client/package.json": source("@test/client", { "@test/model": "workspace:*" }),
  "packages/model/project.json": declaration("model"),
  "packages/model/package.json": source("@test/model"),
};
const historical = {
  "packages/previous/project.json": declaration("previous"),
  "packages/previous/package.json": source("@test/previous"),
};

const fixture = Effect.fnUntraced(function* () {
  const files: Readonly<Record<string, string>> = working;
  const reads = yield* Ref.make<readonly string[]>([]);
  const fs = FileSystem.makeNoop({
    readFileString: (file) =>
      Ref.update(reads, (entries) => [...entries, file]).pipe(
        Effect.andThen(() => {
          const content = files[file.slice("/repo/".length)];
          return content === undefined
            ? Effect.fail(
                PlatformError.systemError({
                  _tag: "NotFound",
                  module: "FileSystem",
                  method: "readFileString",
                  pathOrDescriptor: file,
                }),
              )
            : Effect.succeed(content);
        }),
      ),
  });
  const spawner = ChildProcessSpawner.make((command) =>
    Effect.gen(function* () {
      if (command._tag !== "StandardCommand" || command.command !== "git")
        return yield* Effect.die("Unexpected fixture command");
      const args = command.args.map((arg) => {
        if (typeof arg !== "string") throw new Error("Unexpected redacted fixture argument");
        return arg;
      });
      const historyFiles: Readonly<Record<string, string>> = historical;
      const output =
        args[0] === "ls-files"
          ? Object.keys(files)
              .filter((file) => file.endsWith("project.json"))
              .join("\n")
          : args[0] === "ls-tree"
            ? Object.keys(historical).join("\n")
            : (historyFiles[(args[1] ?? "").slice("exact-ref:".length)] ?? "");
      const stdout = Stream.succeed(new TextEncoder().encode(output));
      return ChildProcessSpawner.makeHandle({
        pid: ChildProcessSpawner.ProcessId(1),
        exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(0)),
        exitStatus: Effect.succeed({ _tag: "Exited", code: ChildProcessSpawner.ExitCode(0) }),
        isRunning: Effect.succeed(false),
        kill: () => Effect.void,
        stdin: Sink.drain,
        stdout,
        stderr: Stream.empty,
        all: stdout,
        getInputFd: () => Sink.drain,
        getOutputFd: () => Stream.empty,
        unref: Effect.succeed(Effect.void),
      });
    }),
  );
  const snapshot = (ref?: string) =>
    makeReleaseSnapshot(ref, "/repo").pipe(
      Effect.provideService(FileSystem.FileSystem, fs),
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.provide(Path.layer),
    );
  return { snapshot, reads };
});

describe("release snapshot ownership", () => {
  it.effect("gets historical membership and descriptors from the exact ref, not the checkout", () =>
    Effect.gen(function* () {
      const { snapshot, reads } = yield* fixture();
      const selected = yield* snapshot("exact-ref");
      expect(selected.packages.map((pkg) => pkg.name)).toEqual(["@test/previous"]);
      expect(yield* selected.read("packages/previous/package.json")).toBe(
        historical["packages/previous/package.json"],
      );
      expect(yield* Ref.get(reads)).toEqual([]);
    }),
  );
});

describe("release cohort configuration", () => {
  it.effect("derives the cohort from the release group nx.json selects", () =>
    Effect.gen(function* () {
      const { packages: cohort } = yield* makeReleaseSnapshot();
      const nxJson = readJsonRecord("nx.json");
      const release = Reflect.get(nxJson, "release");
      if (!isRecord(release)) throw new Error("Expected a release configuration in nx.json.");

      // Derivation reads the `release:cli` tag directly, so Nx must still select
      // the release group by that same tag for the two to describe one cohort.
      expect(Reflect.get(release, "projects")).toEqual([`tag:${RELEASE_COHORT_TAG}`]);
      expect(Reflect.get(release, "projectsRelationship")).toBe("fixed");
      expect(cohort.map(({ name }) => name).sort()).toEqual([
        "@agentxm/axm-darwin-arm64",
        "@agentxm/axm-darwin-x64",
        "@agentxm/axm-linux-arm64",
        "@agentxm/axm-linux-x64",
        "@agentxm/axm-win32-x64",
        "@agentxm/extension-content",
        "@agentxm/extension-model",
        "@agentxm/registry-protocol",
        "@agentxm/specification-metadata",
        "@agentxm/workspace-conventions",
        "axm.sh",
      ]);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
