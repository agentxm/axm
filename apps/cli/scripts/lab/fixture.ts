import { setTimeout as delay } from "node:timers/promises";
import {
  retryObserved,
  transferObserved,
  transferSchedule,
} from "../../src/test-support/lab/observations.js";
import { startHttpRegistry } from "@agentxm/client-e2e-utils/http-registry";
import { acquireWorkspaceTransition } from "@agentxm/workspace-kernel/settlement";
import { WorkspaceTransactionScopeLive } from "@agentxm/workspace-kernel/settlement/live";
import { NativeEntryRemovalLive } from "@agentxm/workspace-kernel/locations/live";
import * as Layer from "effect/Layer";
import * as Scope from "effect/Scope";
import * as Exit from "effect/Exit";
import * as Option from "effect/Option";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { ChildProcess } from "effect/process";
import { sourceCli, sourceArgs } from "./run.js";
import { fixtureEnvironment } from "./environment.js";
import { userError } from "./shared.js";

export interface Scenario {
  readonly name: string;
  readonly args: readonly string[];
  readonly configured?: boolean;
  readonly question?: string;
  readonly condition?: string;
  readonly registry?: boolean;
}

export interface Subject {
  readonly cwd: string;
  readonly env: Record<string, string | undefined>;
}

export const prepare = (example: Scenario, style: { ascii: boolean; plain: boolean }) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped({ prefix: "axm-lab-" });
    const project = (name: string) =>
      Effect.gen(function* () {
        const cwd = path.join(root, name);
        const home = path.join(root, name + "-home");
        const temp = path.join(home, "tmp");
        const bin = path.join(home, "bin");
        for (const dir of [cwd, bin, temp]) yield* fs.makeDirectory(dir, { recursive: true });
        const subject: Subject = { cwd, env: fixtureEnvironment(home, style, process.env) };
        return subject;
      });
    const subject = yield* project("project");
    const seed = (target: Subject, args: readonly string[]) =>
      Effect.scoped(
        Effect.gen(function* () {
          const child = yield* ChildProcess.make(sourceCli.path, sourceArgs(args), {
            ...target,
            extendEnv: false,
            stdin: "ignore",
            stdout: "ignore",
            stderr: "ignore",
            forceKillAfter: "2 seconds",
          });
          const status = yield* child.exitStatus;
          if (status._tag !== "Exited" || status.code !== 0)
            return yield* userError("Lab setup failed running axm " + args.join(" "));
        }),
      ).pipe(
        Effect.timeoutOrElse({
          duration: "20 seconds",
          orElse: () => Effect.fail(userError("Lab setup timed out running axm " + args.join(" "))),
        }),
      );
    const notes: string[] = [];
    let condition = (_output: string) => "local fixture";
    let transfer:
      | (() => {
          observed: boolean;
          integrity: string | undefined;
          longestGap: number;
        })
      | undefined;
    let recover: (() => void) | undefined;
    let interruptOnFile: string | undefined;
    const name = example.name;
    if (example.registry) {
      const multi = name.startsWith("sync-");
      const schedule = transferSchedule(name);
      const controller = new AbortController();
      let armed = false;
      let denial = false;
      let delayed = false;
      let delayObserved = false;
      let hung = false;
      let disconnected = false;
      const writes: number[] = [];
      const server = yield* Effect.acquireRelease(
        Effect.tryPromise(() =>
          startHttpRegistry({
            beforeIndexResponse: async (key) => {
              if (!armed || name !== "install-slow" || key !== "skills/review" || delayed) return;
              delayed = true;
              const start = performance.now();
              await delay(2600, undefined, { signal: controller.signal });
              const elapsed = Math.round(performance.now() - start);
              delayObserved = true;
              notes.push("Delayed metadata for " + key + " by " + String(elapsed) + "ms");
            },
            onContentDenied: (key) => {
              if (!denial) notes.push("Denied " + key);
              denial = true;
            },
            archiveSchedule: schedule,
            hangArchive: name === "sync-interrupt" ? ["skills/triage"] : [],
            onArchiveWrite: (sent, total, elapsed) => {
              writes.push(elapsed);
              notes.push(
                String(elapsed) + "ms  sent " + String(sent) + "/" + String(total) + " bytes",
              );
            },
            onArchiveDisconnect: () => {
              disconnected = true;
              notes.push("Client disconnected");
            },
          }),
        ),
        (s) => Effect.promise(() => s.close()),
      );
      yield* Effect.addFinalizer(() => Effect.sync(() => controller.abort()));
      const producer = yield* project("producer");
      for (const target of [subject, producer]) {
        target.env["AXM_TOKEN"] = "e2e-test-token";
        yield* fs.writeFileString(
          path.join(target.cwd, "axm.json"),
          JSON.stringify({
            agents: ["codex"],
            owner: "@test",
            minimumReleaseAge: "0s",
            defaultRegistry: "test",
            ...(multi && target === subject
              ? { skills: { review: "@test/skills/review", triage: "@test/skills/triage" } }
              : {}),
            sources: [{ name: "test", type: "registry", location: server.url }],
          }),
        );
      }
      for (const skill of multi ? ["review", "triage"] : ["review"]) {
        yield* seed(producer, ["skills", "new", skill, "--owner", "@test"]);
        yield* seed(producer, ["skills", "publish", "@test/skills/" + skill]);
      }
      let start = server.requests.length;
      if (schedule.length)
        transfer = () => ({
          observed:
            !disconnected && transferObserved(schedule, writes, server.requests.slice(start)),
          integrity: server.publishes[0]?.integrity,
          longestGap: Math.max(0, ...writes.slice(1).map((at, i) => at - (writes[i] ?? at))),
        });
      armed = true;
      if (name === "install-retry") server.failNextIndex("skills/review");
      if (name === "sync-partial") server.denyContent("skills/triage");
      if (name === "sync-interrupt") {
        const marker = path.join(root, "interrupt");
        interruptOnFile = marker;
        yield* Effect.forkScoped(
          Effect.gen(function* () {
            const key = yield* Effect.promise(() => server.nextHungArchive());
            hung = true;
            notes.push("Held archive " + key);
            yield* Effect.sleep(2000);
            yield* fs.writeFileString(marker, "");
          }),
        );
      }
      let recovering = false;
      if (multi)
        recover = () => {
          server.allowContent("skills/triage");
          server.resumeArchive("skills/triage");
          notes.length = 0;
          start = server.requests.length;
          recovering = true;
        };
      condition = () => {
        const requests = server.requests.slice(start);
        notes.push(
          ...requests.map(
            (r) => r.method + " " + r.path + " " + (r.status ? String(r.status) : "unfinished"),
          ),
        );
        const missed = "condition not reached";
        if (recovering)
          return requests.some(
            (r) => r.path.includes("/triage/") && r.path.endsWith("/archive") && r.status === 200,
          )
            ? "triage fetched on recovery"
            : "recovery fetch unconfirmed";
        if (name === "sync-interrupt") return hung ? "archive held" : missed;
        if (name === "sync-partial") return denial ? "denial observed" : missed;
        if (name === "install-slow") return delayObserved ? "metadata delay observed" : missed;
        if (transfer) {
          const evidence = transfer();
          notes.push("Archive " + (evidence.integrity ?? "unknown"));
          return evidence.observed ? "transfer observed" : "transfer schedule unconfirmed";
        }
        return retryObserved(requests) ? "retry observed" : missed;
      };
    } else {
      const { cwd } = subject;
      for (const skill of ["review", "triage"]) {
        const source = path.join(cwd, "examples", skill);
        yield* fs.makeDirectory(source, { recursive: true });
        yield* fs.writeFileString(
          path.join(source, "SKILL.md"),
          `---\nname: ${skill}\ndescription: Example ${skill} skill\n---\n# ${skill}\n`,
        );
      }
      if (example.configured)
        yield* fs.writeFileString(
          path.join(cwd, "axm.json"),
          JSON.stringify({ agents: ["codex"] }),
        );
      if (example.name === "first-install-failed" || example.name === "first-install-partial") {
        const directory = path.join(cwd, ".agents", "skills", "review");
        yield* fs.makeDirectory(directory, { recursive: true });
        yield* fs.writeFileString(
          path.join(directory, "SKILL.md"),
          "# Existing local review skill\n",
        );
      }
      if (example.name === "current")
        yield* seed(subject, ["install", "./examples", "--all", "--non-interactive"]);
    }
    if (name === "workspace-busy") {
      // The lab owns a real scoped lease in a process separate from the CLI.
      const lease = yield* Scope.fork(yield* Effect.scope);
      const hold = yield* acquireWorkspaceTransition({ command: "AXM lab holder" }).pipe(
        Effect.provide(
          WorkspaceTransactionScopeLive({
            workspaceDir: path.join(subject.cwd, ".axm"),
            settingsPath: path.join(subject.cwd, "axm.json"),
            lockPath: path.join(subject.cwd, "axm.lock"),
          }).pipe(Layer.provide(NativeEntryRemovalLive)),
        ),
        Scope.provide(lease),
      );
      if (Option.isSome(hold))
        return yield* userError("Lab could not acquire the workspace transition.");
      notes.push("Workspace transition acquired");
      yield* Effect.forkScoped(
        Effect.gen(function* () {
          yield* Effect.sleep(4500);
          yield* Scope.close(lease, Exit.void);
          notes.push("Workspace transition released");
        }),
      );
      condition = (output) =>
        output.includes("AXM lab holder") ? "contention observed" : "contention unconfirmed";
    }
    return { subject, notes, condition, recover, interruptOnFile, transfer };
  });
