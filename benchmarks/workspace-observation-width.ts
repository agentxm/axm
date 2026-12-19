import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
/** Compare source checkouts with the same public wide repository and file Registry. */
import { captureEvidenceInputs } from "@agentxm/test-reporting/specification-evidence";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as Effect from "effect/Effect";
import * as ChildProcess from "effect/process/ChildProcess";
import * as Schema from "effect/Schema";
import { makeFileRegistry } from "@agentxm/registry-client/testing";
import { runObservedProcess } from "./observability-process.js";
import { runVerificationCommand } from "../scripts/verification-process.js";

const checkout = fileURLToPath(new URL("../", import.meta.url));
const baseline = process.env["AXM_OBSERVATION_BASELINE"];
const output = path.join(checkout, "test-results", "workspace-observation-width");
const probe = fileURLToPath(new URL("./workspace-observation-walk-probe.ts", import.meta.url));
const revision = Effect.fnUntraced(function* (root: string) {
  const { revision, sourceDigest } = captureEvidenceInputs(root, {
    runtimeMode: "source",
    runtimeOutputs: [],
  });
  const { stdout } = yield* runVerificationCommand(
    ChildProcess.make("git", ["status", "--porcelain=v1"], { cwd: root }),
  );
  return { revision, modified: stdout.length > 0, sourceDigest };
});
const walkCounts = Schema.fromJsonString(
  Schema.Struct({
    listings: Schema.Int,
    walks: Schema.Struct({ locked: Schema.Int, unlocked: Schema.Int }),
  }),
);
const cases = [
  { name: "current-update", argv: ["update"], outcome: "no-op", walks: [1, 1] },
  { name: "sync-preview", argv: ["sync", "--preview"], outcome: "no-op", walks: [2, 0] },
  { name: "list", argv: ["list"], outcome: "completed", walks: [0, 0] },
] as const;
const sources = [
  ...(baseline ? [{ name: "baseline", root: path.resolve(baseline) }] : []),
  { name: "candidate", root: checkout },
];

NodeRuntime.runMain(
  Effect.scoped(
    Effect.gen(function* () {
      const revisions = Object.fromEntries(
        yield* Effect.forEach(sources, (source) =>
          revision(source.root).pipe(Effect.map((captured) => [source.name, captured] as const)),
        ),
      );
      if (
        process.env["AXM_WORKSPACE_EVIDENCE_FINAL"] === "1" &&
        (revisions["baseline"]?.revision !== "50ee63d2878979b7befbe3aaad2a6e7b982e607d" ||
          Object.values(revisions).some((source) => source.modified))
      )
        throw new Error(
          "The final width comparison requires the clean starting revision and the clean implementation.",
        );
      fs.mkdirSync(output, { recursive: true });
      const artifacts = fs.mkdtempSync(path.join(output, "run-"));
      const scratch = yield* Effect.acquireRelease(
        Effect.sync(() =>
          fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-wide-workspace-"))),
        ),
        (root) => Effect.sync(() => fs.rmSync(root, { recursive: true, force: true })),
      );
      const registry = makeFileRegistry({ root: path.join(scratch, "registry") });
      const version = [{ version: "1.0.0", body: "Wide public fixture." }];
      registry.writeRule("review", version);
      registry.writeKnowledge("guide", version);
      const measured = [];
      for (const width of [128, 1024]) {
        const workspace = path.join(scratch, "workspace-" + width);
        const home = path.join(scratch, "home-" + width);
        fs.mkdirSync(home);
        fs.mkdirSync(workspace);
        fs.writeFileSync(
          path.join(workspace, "axm.json"),
          JSON.stringify({
            owner: "@acme",
            agents: ["claude-code"],
            instructionFiles: { fileName: "AGENTS.md" },
            defaultRegistry: registry.source.name,
            sources: [registry.source],
          }),
        );
        for (let i = 0; i < width; i++) {
          const directory = path.join(
            workspace,
            "wide-tree",
            "directory-" + String(i).padStart(4, "0"),
          );
          fs.mkdirSync(directory, { recursive: true });
          fs.writeFileSync(path.join(directory, "README.md"), "Ordinary unowned content.\n");
        }
        const invoke = (
          source: (typeof sources)[number],
          args: ReadonlyArray<string>,
          id: string,
          profile: boolean,
        ) =>
          Effect.gen(function* () {
            const dir = path.join(artifacts, String(width), source.name, id);
            const file = path.join(dir, "walks.json");
            const result = yield* runObservedProcess({
              executable: path.join(source.root, "apps/cli/src/main.ts"),
              prefix: [
                process.execPath,
                "--conditions=axm-source",
                ...(profile ? ["--preload", probe] : []),
              ],
              args: [...args, "--json", "--quiet", "--non-interactive"],
              cwd: workspace,
              measureRss: false,
              artifacts: dir,
              environment: {
                PATH: process.env["PATH"],
                HOME: home,
                AXM_USER_HOME: home,
                AXM_NO_UPDATE_CHECK: "1",
                AXM_TELEMETRY: "0",
                XDG_CACHE_HOME: path.join(home, "cache"),
                ...(profile ? { AXM_WIDE_SAMPLE: file } : {}),
                BUN_RUNTIME_TRANSPILER_CACHE_PATH: path.join(scratch, "transpiler"),
                GIT_CONFIG_NOSYSTEM: "1",
                CI: "1",
              },
            });
            if (result.exitCode !== 0)
              throw new Error("Wide workspace command failed. Inspect " + dir);
            const wire = yield* Schema.decodeUnknownEffect(
              Schema.fromJsonString(
                Schema.Struct({ ok: Schema.Literal(true), outcome: Schema.String }),
              ),
            )(result.stdout);
            return {
              outcome: wire.outcome,
              ...(profile
                ? yield* Schema.decodeUnknownEffect(walkCounts)(fs.readFileSync(file, "utf8"))
                : { durationMs: result.durationMs }),
            };
          });
        const first = sources[0];
        if (!first) throw new Error("Missing comparison source.");
        for (const [kind, name] of [
          ["rules", "review"],
          ["knowledge", "guide"],
        ]) {
          yield* invoke(first, ["install", "@acme/" + kind + "/" + name], "install-" + kind, false);
        }
        const state = () =>
          ["axm.json", "axm.lock", "AGENTS.md"].map((file) =>
            fs.readFileSync(path.join(workspace, file), "utf8"),
          );
        const initial = state();
        for (const entry of cases)
          for (let repetition = 0; repetition < 4; repetition++) {
            const profile = repetition === 3;
            for (const source of repetition % 2 === 0 ? sources : [...sources].reverse()) {
              const result = yield* invoke(
                source,
                entry.argv,
                entry.name + "-" + repetition,
                profile,
              );
              if (
                result.outcome !== entry.outcome ||
                state().some((text, index) => text !== initial[index])
              )
                throw new Error(
                  "Wide workspace output or durable state disagrees for " + entry.name,
                );
              if (
                "walks" in result &&
                source.name === "candidate" &&
                (result.walks.unlocked !== entry.walks[0] || result.walks.locked !== entry.walks[1])
              )
                throw new Error(
                  "Unexpected instruction walks for " +
                    entry.name +
                    ": " +
                    JSON.stringify(result.walks),
                );
              measured.push({
                width,
                source: source.name,
                operation: entry.name,
                repetition,
                profile,
                ...result,
              });
            }
          }
      }
      let inputsStable = true;
      for (const source of sources) {
        const original = revisions[source.name];
        const end = yield* revision(source.root);
        inputsStable =
          original?.revision === end.revision &&
          original.sourceDigest === end.sourceDigest &&
          original.modified === end.modified;
        if (!inputsStable) break;
      }
      fs.writeFileSync(
        path.join(artifacts, "report.json"),
        JSON.stringify({ revisions, inputsStable, measured }, null, 2) + "\n",
      );
      if (!inputsStable) throw new Error("A measured source changed during the width comparison.");
      console.log("Wide workspace comparison:", path.join(artifacts, "report.json"));
    }),
  ).pipe(Effect.provide(NodeServices.layer)),
);
