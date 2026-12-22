import {
  observeHookConfigurationHash,
  hookReceiptFilename,
  hookReceiptDirectory,
} from "@agentxm/extension-kinds/hooks";
import {
  HookFixtureResultSchema,
  type HookTestResult,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";
/** Explicit execution of native hook fixtures. Static lifecycle operations never call this. */
import * as Clock from "effect/Clock";
import { arch, platform } from "node:os";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import * as Stream from "effect/Stream";
import * as Redacted from "effect/Redacted";
import type * as CommandLine from "effect/process/CommandLine";
import { ChildProcess } from "effect/process";
import {
  envOption,
  isLexicallyWithin,
  writeFileAtomic,
  NetworkDisabled,
} from "@agentxm/host-primitives";
import { readExtensionManifest } from "@agentxm/extension-content";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";
import {
  resolveHookConfiguration,
  type HookConfigurationValues,
  type HookValue,
} from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import {
  computePackageContentHash,
  WorkspaceLocation,
  withLiveWorkspaceObservations,
} from "@agentxm/workspace-kernel/workspace-state";
import { fixtureResponse } from "./fixture-response.js";
import { authoringRefused } from "../errors.js";

/** Limits apply independently to stdin, expected files, and each output stream. */
const HOOK_TEST_MAX_BYTES = 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_TIMEOUT_MS = 60_000;
const failed = (detail: string) => authoringRefused({ category: "validation", detail });

const collectBounded = <E>(stream: Stream.Stream<Uint8Array, E>) =>
  Effect.gen(function* () {
    const decoder = new TextDecoder();
    const output = yield* Stream.runFoldEffect(
      stream,
      () => ({ text: "", bytes: 0 }),
      (state, chunk) => {
        const bytes = state.bytes + chunk.byteLength;
        return bytes > HOOK_TEST_MAX_BYTES
          ? Effect.fail(failed("Hook output exceeded the 1 MiB limit"))
          : Effect.succeed({ bytes, text: state.text + decoder.decode(chunk, { stream: true }) });
      },
    );
    return output.text + decoder.decode();
  });

interface HookTestRequest {
  readonly directory: string;
  readonly configuration?: HookConfigurationValues;
  readonly fixtures?: ReadonlyArray<string>;
}

/** A saved receipt describes this invocation only; native loading and future environment are unknown. */
const executeFixtures = Effect.fnUntraced(function* (request: HookTestRequest) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const location = yield* WorkspaceLocation;
  const root = yield* fs.realPath(path.resolve(location.baseDir, request.directory));
  const manifestFile = manifestFilenameForType("hook");
  // The manifest's bytes stay private to this run: the content hash below
  // frames them in place of reading the manifest file a second time.
  let manifestBytes: Uint8Array | undefined;
  const { manifest } = yield* readExtensionManifest(root, "hook", {
    receiveBytes: (bytes) => {
      manifestBytes = bytes;
    },
  }).pipe(Effect.withSpan("Hook.readBeforeFixture"));
  const resolved = resolveHookConfiguration(manifest, request.configuration ?? {});
  if (Result.isFailure(resolved))
    return yield* failed(
      resolved.failure.map((issue) => `${issue.key}: ${issue.message}`).join("; "),
    );
  const values = resolved.success;
  const fixtures = (manifest.fixtures ?? []).filter(
    (fixture) => request.fixtures === undefined || request.fixtures.includes(fixture.id),
  );
  if (fixtures.length === 0)
    return yield* failed(
      "No matching fixtures; declare fixtures in hook.json before running hooks test",
    );
  for (const id of request.fixtures ?? []) {
    if (!fixtures.some((fixture) => fixture.id === id))
      return yield* failed(`Unknown hook fixture: ${id}`);
  }
  const packageFile = (relative: string) =>
    Effect.gen(function* () {
      const absolute = yield* fs
        .realPath(path.resolve(root, relative))
        .pipe(
          Effect.mapError(() =>
            failed(
              `Hook test resource is unavailable: ${relative}. Distributed packages may omit fixtures; test the authoring source containing those files.`,
            ),
          ),
        );
      if (!isLexicallyWithin(path, root, absolute)) {
        return yield* failed(`Hook resource escapes its package: ${relative}`);
      }
      const stat = yield* fs.stat(absolute);
      if (stat.type !== "File" || stat.size > BigInt(HOOK_TEST_MAX_BYTES)) {
        return yield* failed(
          `Hook fixture resource must be a file no larger than 1 MiB: ${relative}`,
        );
      }
      return absolute;
    });
  // Text the content hash decoded, keyed by package-relative path; it serves
  // only the first fixture's reads and is cleared before any hook runs.
  const hashedText = new Map<string, string>();
  const read = (relative: string) =>
    packageFile(relative).pipe(
      Effect.flatMap((absolute) => {
        const text = hashedText.get(path.relative(root, absolute));
        return text === undefined ? fs.readFileString(absolute) : Effect.succeed(text);
      }),
    );
  const environmentNames = new Set<string>(["PATH", "HOME", "TMPDIR", "SystemRoot", "PATHEXT"]);
  const value = (input: HookValue): Effect.Effect<CommandLine.Word, OperationRefused> =>
    Effect.gen(function* () {
      if (typeof input === "string") return input;
      const configured = "config" in input ? values[input.config] : input;
      if (configured === undefined)
        return yield* failed(
          `Missing configuration value: ${"config" in input ? input.config : ""}`,
        );
      if (typeof configured !== "object") return String(configured);
      environmentNames.add(configured.env);
      const env = yield* envOption(configured.env).pipe(
        Effect.mapError(() => failed(`Cannot read environment reference ${configured.env}`)),
      );
      if (Option.isNone(env))
        return yield* failed(`Environment reference ${configured.env} is not set`);
      return Redacted.make(env.value);
    });
  const bindingOf = (fixture: (typeof fixtures)[number]) => {
    const implementation = manifest.implementations.find(
      (candidate) => candidate.id === fixture.implementation,
    );
    const binding = implementation?.bindings.find((candidate) => candidate.id === fixture.binding);
    return implementation === undefined || binding === undefined
      ? undefined
      : { implementation, binding };
  };
  // Nothing executes between the content hash and the first fixture's reads,
  // so the hash walk decodes that fixture's declared files for them. Every
  // later fixture follows a hook process and reads its files live.
  const first = fixtures[0];
  const firstFiles =
    first === undefined || bindingOf(first) === undefined
      ? []
      : [first.input, first.expect.stdout, first.expect.stderr].flatMap((relative) =>
          relative === undefined ? [] : [path.relative(root, path.resolve(root, relative))],
        );
  const startedAt = yield* Clock.currentTimeMillis;
  const contentHash = yield* computePackageContentHash(root, {
    ...(manifestBytes === undefined
      ? {}
      : { rootFile: { name: manifestFile, bytes: manifestBytes } }),
    decodeText: {
      entries: firstFiles,
      receive: (relative, text) => {
        hashedText.set(relative, text);
      },
    },
  }).pipe(Effect.withSpan("Hook.readBeforeFixture"));
  const configurationHash = yield* observeHookConfigurationHash(values, root, "proposed");
  const results: Array<typeof HookFixtureResultSchema.Type> = [];
  for (const fixture of fixtures) {
    const bound = bindingOf(fixture);
    if (bound === undefined)
      return yield* failed(`Fixture ${fixture.id} references a missing binding`);
    const { implementation, binding } = bound;
    // Input, stdout and stderr can name the same file. A completed child may
    // replace it, so sharing ends before that child starts.
    const selectedText = new Map<string, string>();
    const fixtureText = (file: string) =>
      Effect.gen(function* () {
        const selected = selectedText.get(file);
        if (selected !== undefined) return selected;
        const text = yield* read(file);
        selectedText.set(file, text);
        return text;
      }).pipe(Effect.withSpan("Hook.selectFixtureInput"));
    const input = yield* fixtureText(fixture.input);
    // Fixtures describe native JSON requests; reject invalid JSON before launching executable code.
    const requestBody: unknown = yield* Effect.try({
      try: (): unknown => JSON.parse(input),
      catch: () => failed(`Fixture ${fixture.id} is not valid native JSON`),
    });
    if (
      fixture.expect.response !== undefined &&
      (typeof requestBody !== "object" ||
        requestBody === null ||
        !("hook_event_name" in requestBody) ||
        requestBody.hook_event_name !== binding.event)
    )
      return yield* failed(
        `Fixture ${fixture.id} must provide a matching native hook_event_name for a response assertion`,
      );
    const expectedOut =
      fixture.expect.stdout === undefined ? undefined : yield* fixtureText(fixture.expect.stdout);
    const expectedErr =
      fixture.expect.stderr === undefined ? undefined : yield* fixtureText(fixture.expect.stderr);
    hashedText.clear();
    const entrypoint = yield* packageFile(binding.handler.entrypoint);
    const argv = yield* Effect.forEach(binding.handler.args ?? [], value);
    const env: Record<string, CommandLine.Word> = {};
    for (const name of ["PATH", "HOME", "TMPDIR", "SystemRoot", "PATHEXT"]) {
      const current = yield* envOption(name).pipe(
        Effect.mapError(() => failed(`Cannot read ${name} for hook execution`)),
      );
      if (Option.isSome(current)) env[name] = current.value;
    }
    for (const [name, inputValue] of Object.entries(binding.handler.env ?? {}))
      env[name] = yield* value(inputValue);
    const runtime = binding.handler.runtime === "python" ? "python3" : binding.handler.runtime;
    const timeout = Math.min(binding.handler.timeoutMs ?? DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS);
    const invocation = yield* Effect.scoped(
      Effect.gen(function* () {
        const child = yield* ChildProcess.make(runtime, [entrypoint, ...argv], {
          cwd: root,
          env,
          extendEnv: false,
          forceKillAfter: "1 second",
          stdin: Stream.make(new TextEncoder().encode(input)),
        });
        const { status, stdout, stderr } = yield* Effect.all(
          {
            status: child.exitStatus,
            stdout: collectBounded(child.stdout),
            stderr: collectBounded(child.stderr),
          },
          { concurrency: 3 },
        );
        if (status._tag === "Signaled")
          return yield* failed(`Hook process terminated by ${status.signal}`);
        return { exitCode: status.code, stdout, stderr };
      }),
    ).pipe(
      Effect.withSpan("Hook.externalFixture"),
      Effect.timeout(timeout),
      Effect.mapError((error) =>
        error._tag === "TimeoutError"
          ? `Hook fixture timed out after ${timeout} ms`
          : ((error instanceof OperationRefused ? error.detail : undefined) ??
            "Hook process could not run; verify the declared interpreter is available"),
      ),
      Effect.result,
    );
    const observation = Result.isSuccess(invocation) ? invocation.success : undefined;
    const stdoutMatches =
      observation === undefined || expectedOut === undefined
        ? null
        : observation.stdout === expectedOut;
    const stderrMatches =
      observation === undefined || expectedErr === undefined
        ? null
        : observation.stderr === expectedErr;
    const response = fixtureResponse(implementation.protocol, binding.event, observation);
    const passed =
      (fixture.expect.response === undefined || fixture.expect.response === response) &&
      observation?.exitCode === fixture.expect.exitCode &&
      stdoutMatches !== false &&
      stderrMatches !== false;
    results.push({
      fixture: fixture.id,
      implementation: implementation.id,
      binding: binding.id,
      protocol: implementation.protocol,
      runtime,
      runtimeVersion: null,
      outcome: passed ? "passed" : "failed",
      response,
      expectedExitCode: fixture.expect.exitCode,
      observedExitCode: observation?.exitCode ?? null,
      stdoutMatches,
      stderrMatches,
      detail: Result.isFailure(invocation)
        ? invocation.failure
        : passed
          ? "Expected exit and declared output matched"
          : "Exit or declared output differed. Response assertions require a recognized native result. Raw output is omitted to protect consumer secrets",
    });
  }
  const afterHash = yield* computePackageContentHash(root).pipe(
    Effect.withSpan("Hook.verifyAfterFixture", {
      attributes: { "axm.candidate.material-inputs": contentHash },
    }),
  );
  if (afterHash !== contentHash)
    return yield* failed(
      "Hook execution changed package content; no current-content receipt was written",
    );
  const completedAt = yield* Clock.currentTimeMillis;
  const directory = hookReceiptDirectory(path, location.runtimeDir);
  const receiptPath = path.join(directory, hookReceiptFilename(root));
  const result: HookTestResult = {
    kind: "fixture-execution",
    extension: `${manifest.owner}/hooks/${manifest.name}`,
    version: manifest.version,
    contentHash,
    configurationHash,
    startedAt,
    completedAt,
    cwd: "package-root",
    scope: location.scope,
    platform: { os: platform(), architecture: arch() },
    environment: [...environmentNames].sort(),
    environmentFreshness: "historical-only",
    nativeInvocation: "not-observed",
    sandboxed: false,
    fixtures: results,
    passed: results.every((fixture) => fixture.outcome === "passed"),
    receiptPath,
  };
  yield* fs.makeDirectory(directory, { recursive: true });
  yield* writeFileAtomic(fs, {
    targetPath: receiptPath,
    content: `${JSON.stringify(result, null, 2)}\n`,
    mode: 0o600,
    mapError: () => failed("Could not write local hook execution receipt"),
  });
  return result;
});

/**
 * Run selected Hook fixtures in the supplied package directory. Offline mode refuses
 * execution. A receipt describes this invocation only.
 *
 * @example
 * ```ts
 * import { TestHook } from "@agentxm/workspace-features/authoring"
 * const run = TestHook.run({ directory: "./hooks/review" })
 * ```
 */
export const TestHook = {
  run: Effect.fn("Hook.testFixtures")(function* (request: HookTestRequest) {
    if (yield* NetworkDisabled)
      return yield* authoringRefused({
        category: "network",
        detail:
          "network-required: --offline refuses Hook execution without enforced network isolation.",
      });
    return yield* withLiveWorkspaceObservations(executeFixtures(request));
  }),
};
