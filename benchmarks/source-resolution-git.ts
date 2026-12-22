import { once } from "node:events";
import * as fs from "node:fs";
import * as net from "node:net";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Deferred from "effect/Deferred";
import * as ChildProcess from "effect/process/ChildProcess";
import { runVerificationCommand } from "../scripts/verification-process.js";
import { fixtureFailure } from "./observability-contract.js";
import * as Schema from "effect/Schema";
import { getStaticTOMLValue, parseTOML } from "toml-eslint-parser";
import { startLifecycleGitSource } from "./lifecycle-sources.js";
import { copy, emptySample } from "./mixed-workspace-reset.js";
import { jsonFile, runMixedCli } from "./mixed-workspace-process.js";

type Arm = "baseline" | "candidate";
const connectionDelay = 120;

/** Git's four-hex-digit packet framing. Only sideband channel 1 carries pack bytes. */
function packets(bytes: Buffer) {
  const payloads: Buffer[] = [];
  for (let offset = 0; offset < bytes.length;) {
    const length = Number.parseInt(bytes.toString("ascii", offset, offset + 4), 16);
    if (!Number.isInteger(length) || offset + length > bytes.length)
      throw new Error("Invalid Git packet");
    if (length > 4) payloads.push(bytes.subarray(offset + 4, offset + length));
    offset += Math.max(4, length);
  }
  return payloads;
}
async function gitWire(origin: string) {
  const remote = new URL(origin);
  const upstreamPort = Number(remote.port);
  type Exchange = { commands: string[]; wants: string[]; refPrefixes: string[]; packBytes: number };
  let recording: Exchange[] | undefined;
  const sockets = new Set<net.Socket>();
  let parseFailure: unknown;
  const server = net.createServer((client) => {
    sockets.add(client);
    const records = recording;
    const request: Buffer[] = [],
      response: Buffer[] = [];
    client.on("error", () => client.destroy());
    // All runs use the same connection cost. Timed runs pipe bytes without capture.
    const pending = setTimeout(() => {
      const upstream = net.connect(upstreamPort, remote.hostname);
      upstream.on("error", () => client.destroy());
      if (records) {
        client.on("data", (b: Buffer) => request.push(b));
        upstream.on("data", (b: Buffer) => response.push(b));
        upstream.on("end", () => {
          try {
            const asks = packets(Buffer.concat(request)).map((p) => p.toString("utf8").trim());
            const pack = Buffer.concat(
              packets(Buffer.concat(response))
                .filter((p) => p[0] === 1)
                .map((p) => p.subarray(1)),
            );
            if (pack.length && pack.toString("ascii", 0, 4) !== "PACK")
              throw new Error("Unrecognized Git sideband");
            records.push({
              commands: asks.filter((s) => s.startsWith("command=")),
              refPrefixes: asks.filter((s) => s.startsWith("ref-prefix ")),
              wants: asks.filter((s) => s.startsWith("want ")),
              packBytes: pack.length,
            });
          } catch (cause) {
            parseFailure = cause;
          }
        });
      }
      client.pipe(upstream).pipe(client);
      client.on("close", () => upstream.destroy());
    }, connectionDelay);
    client.once("close", () => {
      clearTimeout(pending);
      sockets.delete(client);
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") {
    server.close();
    throw new Error("Missing Git port");
  }
  remote.port = String(address.port);
  return {
    url: remote.href,
    record: (): Exchange[] => (recording = []),
    stop: () => {
      recording = undefined;
      if (parseFailure !== undefined) throw parseFailure;
    },
    close: Effect.callback<void>((resume) => {
      server.close((error) => resume(error ? Effect.die(error) : Effect.void));
      for (const socket of sockets) socket.destroy();
    }),
  };
}

export const compareGit = Effect.fnUntraced(function* (
  root: string,
  output: string,
  bins: Readonly<Record<Arm, string>>,
) {
  fs.mkdirSync(root);
  const source = yield* startLifecycleGitSource(root);
  const upstream = path.join(root, "bench.git"),
    authored = path.join(root, "git-source");
  const wire = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () => gitWire(source.url),
      catch: (cause) => fixtureFailure(String(cause)),
    }),
    (listener) => listener.close,
  );
  const run = (args: readonly string[]) =>
    runVerificationCommand(ChildProcess.make("git", args, { cwd: authored }));
  const git = (...args: readonly string[]) =>
    run(args).pipe(Effect.map(({ stdout }) => stdout.trim()));
  const sample = {
    workspace: path.join(root, "trial", "workspace"),
    home: path.join(root, "trial", "home"),
  };
  const seed = path.join(root, "seed"),
    artifacts = path.join(output, "git");
  fs.mkdirSync(artifacts);
  const invoke = Effect.fnUntraced(function* (arm: Arm, args: readonly string[], trace?: string) {
    const result = yield* runMixedCli(
      { binary: bins[arm] },
      sample,
      args,
      undefined,
      trace ? { environment: { GIT_TRACE2_EVENT: trace } } : undefined,
    );
    if (result.code !== 0)
      return yield* fixtureFailure(args.join(" ") + " failed: " + result.stdout + result.stderr);
    return result;
  });
  const branch = (sha: string) => git("--git-dir", upstream, "update-ref", "refs/heads/main", sha);
  const skill = path.join(authored, "vendor/bench-git/src/SKILL.md");
  const hook = path.join(authored, "vendor/audit");
  const commit = Effect.fnUntraced(function* (tag: string) {
    fs.appendFileSync(skill, "\n" + tag + "\n");
    fs.writeFileSync(path.join(hook, "src/hook.sh"), "#!/bin/sh\n# " + tag + "\nexit 0\n");
    yield* git("add", ".");
    yield* git("commit", "-qm", tag);
    yield* git("push", "--quiet", upstream, "main");
    return yield* git("rev-parse", "HEAD");
  });
  const reset = () => {
    emptySample(sample);
    copy(seed, sample.workspace);
  };
  const compareTrees = Effect.fnUntraced(function* (sha: string) {
    const lock = getStaticTOMLValue(
      parseTOML(fs.readFileSync(path.join(sample.workspace, "axm.lock"), "utf8")),
    );
    const packages = Schema.decodeUnknownSync(
      Schema.Array(
        Schema.Struct({ id: Schema.String, commit: Schema.String, "git-tree": Schema.String }),
      ),
    )(lock["package"]);
    if (packages.length !== 2) throw new Error("Expected two locked Git packages");
    const materialized = path.join(sample.workspace, "agent_extensions");
    const manifests = fs
      .readdirSync(materialized, { recursive: true, encoding: "utf8" })
      .filter((f) => ["skill.json", "hook.json"].includes(path.basename(f)));
    if (manifests.length !== 2)
      throw new Error("Expected two installed manifests: " + manifests.join(","));
    for (const manifest of manifests) {
      const pkg = path.dirname(manifest);
      const name = path.basename(pkg);
      const packageRoot = path.join(materialized, pkg);
      const record = packages.find((row) => row.id === pkg.split(path.sep).join("/"));
      if (
        record?.commit !== sha ||
        record["git-tree"] !== (yield* git("rev-parse", sha + ":vendor/" + name))
      )
        throw new Error("Lock does not record the selected commit and package tree for " + name);
      const files = fs
        .readdirSync(packageRoot, { recursive: true, encoding: "utf8" })
        .filter((f) => fs.lstatSync(path.join(packageRoot, f)).isFile())
        .sort();
      const approved = (yield* git("ls-tree", "-r", "--name-only", sha + ":vendor/" + name))
        .split("\n")
        .sort();
      if (JSON.stringify(files) !== JSON.stringify(approved))
        throw new Error("Different file membership in " + pkg + ": " + JSON.stringify(files));
      for (const file of files) {
        const { stdoutBytes } = yield* run(["show", sha + ":vendor/" + name + "/" + file]);
        if (!fs.readFileSync(path.join(packageRoot, file)).equals(stdoutBytes))
          throw new Error("Different approved bytes: " + file);
      }
    }
  });
  fs.mkdirSync(path.join(hook, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(hook, "hook.json"),
    JSON.stringify({
      owner: "@acme",
      type: "hook",
      name: "audit",
      version: "1.0.0",
      bindings: { audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" } },
      implementations: [
        {
          id: "claude",
          protocol: "claude-code",
          bindings: [
            {
              id: "audit",
              event: "PreToolUse",
              handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
            },
          ],
        },
      ],
    }),
  );
  const old = yield* commit("initial hooks");
  emptySample(sample);
  fs.writeFileSync(
    path.join(sample.workspace, "axm.json"),
    JSON.stringify({
      owner: "@acme",
      agents: ["claude-code"],
      skills: { "bench-git": wire.url },
      hooks: { audit: wire.url },
    }),
  );
  yield* invoke("baseline", ["sync", "--accept-execution-changes"]);
  yield* compareTrees(old);
  copy(sample.workspace, seed);
  const approved = yield* commit("approved guidance"),
    advanced = yield* commit("later guidance");
  const update = ["update", "--accept-execution-changes"];
  for (let round = 0; round <= 5; round++) {
    for (const arm of round % 2
      ? (["baseline", "candidate"] as const)
      : (["candidate", "baseline"] as const)) {
      reset();
      yield* branch(approved);
      const exchanges = round === 0 ? wire.record() : undefined;
      const trace = round === 0 ? path.join(artifacts, arm + "-trace.jsonl") : undefined;
      const result = yield* invoke(arm, update, trace);
      wire.stop();
      yield* compareTrees(approved);
      jsonFile(path.join(artifacts, arm + "-" + round + ".json"), {
        arm,
        round,
        ms: result.ms,
        connectionDelay,
        old,
        approved,
        advanced,
        exchanges,
      });
      if (arm === "candidate" && trace) {
        const events = fs
          .readFileSync(trace, "utf8")
          .trim()
          .split("\n")
          .map((line) =>
            Schema.decodeUnknownSync(
              Schema.fromJsonString(
                Schema.Struct({
                  event: Schema.String,
                  argv: Schema.optional(Schema.Array(Schema.String)),
                }),
              ),
            )(line),
          );
        const starts = events
          .filter((event) => event.event === "start")
          .map((event) => event.argv ?? []);
        if (
          starts.filter((argv) => argv[1] === "ls-remote").length !== 1 ||
          starts.some((argv) => argv[1] === "clone") ||
          starts.filter((argv) => argv[1] === "fetch" && argv.at(-1) === approved).length !== 1
        )
          throw new Error("Expected one moving-ref lookup and one exact commit fetch");
      }
      if (arm === "candidate" && exchanges && exchanges.filter((e) => e.packBytes > 0).length !== 1)
        throw new Error("Expected one object transfer: " + JSON.stringify(exchanges));
    }
  }
  reset();
  yield* branch(approved);
  const exchanges = wire.record();
  let transcript = "",
    approvedAt: number | undefined;
  const prompted = yield* Deferred.make<void>();
  const attempt = <A>(operation: () => A) =>
    Effect.try({
      try: operation,
      catch: (cause) => fixtureFailure(String(cause)),
    });
  // The interactive protocol moves the remote ref at the prompt, before
  // sending approval. The process and the terminal have distinct lifetimes.
  const code = yield* Effect.acquireUseRelease(
    attempt(
      () =>
        new Bun.Terminal({
          cols: 120,
          rows: 40,
          data: (_terminal, bytes) => {
            transcript += Buffer.from(bytes).toString();
            if (approvedAt === undefined && transcript.includes("Apply changes?")) {
              approvedAt = exchanges.length;
              Deferred.doneUnsafe(prompted, Effect.void);
            }
          },
        }),
    ),
    (terminal) =>
      Effect.acquireUseRelease(
        attempt(() =>
          Bun.spawn({
            cmd: [bins.candidate, "update"],
            terminal,
            cwd: sample.workspace,
            env: {
              PATH: process.env["PATH"],
              HOME: sample.home,
              AXM_USER_HOME: sample.home,
              AXM_NO_UPDATE_CHECK: "1",
              AXM_TELEMETRY: "0",
              TERM: "xterm-256color",
              GIT_CONFIG_NOSYSTEM: "1",
            },
          }),
        ),
        (child) =>
          Effect.raceFirst(
            Effect.promise(() => child.exited),
            Deferred.await(prompted).pipe(
              Effect.andThen(branch(advanced)),
              Effect.andThen(attempt(() => terminal.write("y"))),
              Effect.andThen(Effect.never),
            ),
          ).pipe(Effect.timeout("30 seconds")),
        (child) =>
          Effect.gen(function* () {
            if (child.exitCode === null && child.signalCode === null)
              yield* attempt(() => child.kill("SIGKILL"));
            yield* Effect.promise(() => child.exited);
          }),
      ),
    (terminal) =>
      attempt(() => {
        terminal.close();
        fs.writeFileSync(path.join(artifacts, "review.txt"), transcript);
        wire.stop();
      }),
  );
  if (code !== 0 || approvedAt === undefined)
    return yield* fixtureFailure("Git review prompt did not complete: " + transcript.slice(-1500));
  yield* compareTrees(approved);
  if (exchanges.slice(approvedAt).some((e) => e.packBytes > 0))
    return yield* fixtureFailure("Objects sent after approval");
  jsonFile(path.join(artifacts, "after-review.json"), {
    approved,
    advanced,
    approvedAt,
    exchanges,
  });
  yield* invoke("candidate", update);
  yield* compareTrees(advanced);
  yield* branch(approved);
  fs.rmSync(path.join(sample.workspace, "agent_extensions"), { recursive: true });
  const restore = wire.record();
  yield* invoke("candidate", ["sync", "--accept-execution-changes"]);
  wire.stop();
  yield* compareTrees(advanced);
  const noop = wire.record();
  const trace = path.join(artifacts, "noop-trace.jsonl");
  yield* invoke("candidate", ["sync"], trace);
  wire.stop();
  if (noop.length || fs.existsSync(trace)) throw new Error("Unchanged sync invoked Git");
  jsonFile(path.join(artifacts, "restore-and-noop.json"), {
    restore,
    noop,
    locked: advanced,
    advertised: approved,
  });
}, Effect.scoped);
