import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";
import { fixtureFailure } from "./observability-contract.js";
/** Paired source-resolution evidence. Both binaries see the same workspace, host and proxy. */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { resolveBinaryPath } from "@agentxm/test-support/distribution-targets";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ResolutionRequestSchema } from "@agentxm/registry-protocol/unstable/registry/resolutions";
import { toExtensionTypePlural } from "@agentxm/extension-model/unstable/extensions";
import type { RequestRecord } from "./lifecycle-registry.js";
import * as FetchHttpClient from "effect/http/FetchHttpClient";

import { startMixedWorkspaceFixture } from "./mixed-workspace-fixture.js";
import { gitRevision, jsonFile, runMixedCli } from "./mixed-workspace-process.js";
import { copy, emptySample, resetForTrial } from "./mixed-workspace-reset.js";
import {
  requireCleanProjections,
  verifyOutcome,
  workspaceState,
  workspaceUpdates,
  type Scenario,
} from "./mixed-workspace-scenarios.js";
import { compareGit } from "./source-resolution-git.js";
import { campaignProxy, startQualityController } from "./quality-proxy-server.js";

const base = process.env["AXM_BASELINE_BINARY"];
if (!base) throw new Error("Set AXM_BASELINE_BINARY to the compiled baseline executable");
const binaries = {
  baseline: fs.realpathSync(base),
  candidate: fs.realpathSync(resolveBinaryPath(process.env)),
};
const output = fs.mkdtempSync(path.join(path.dirname(binaries.baseline), "comparison-"));
const main = Effect.gen(function* () {
  const files = yield* FileSystem.FileSystem;
  const scratch = yield* files.realPath(
    yield* files.makeTempDirectoryScoped({ prefix: "axm-resolution-" }),
  );
  const sample = {
    workspace: path.join(scratch, "trial/workspace"),
    home: path.join(scratch, "trial/home"),
  };
  const registryRoot = path.join(scratch, "registry");
  const revision = yield* gitRevision(".");
  const digest = (content: Buffer | string) => createHash("sha256").update(content).digest("hex");
  const forward = ["baseline", "candidate"] as const;
  const backward = ["candidate", "baseline"] as const;
  type Arm = (typeof forward)[number];
  const invoke = Effect.fnUntraced(function* (arm: Arm, args: readonly string[], receipt?: string) {
    const result = yield* runMixedCli(
      { binary: binaries[arm] },
      sample,
      args,
      receipt ? { receipt, revision } : undefined,
    );
    if (result.code !== 0)
      return yield* fixtureFailure(args.join(" ") + " failed: " + result.stderr + result.stdout);
    return result;
  });
  const setup = (args: readonly string[]) => Effect.asVoid(invoke("baseline", args));
  const readDocument = Schema.decodeUnknownSync(
    Schema.fromJsonString(
      Schema.Struct({
        mode: Schema.String,
        outcome: Schema.String,
        result: Schema.Struct({
          counts: Schema.Record(Schema.String, Schema.Number),
          units: Schema.Array(Schema.Struct({ id: Schema.String, state: Schema.String })),
        }),
      }),
    ),
  );
  const resolutionSchedule = (requests: readonly RequestRecord[]) =>
    requests.flatMap((r) => {
      const prefix = "POST /v1/resolutions ";
      if (!r.key.startsWith(prefix)) return [];
      const body = Schema.decodeUnknownSync(Schema.fromJsonString(ResolutionRequestSchema))(
        r.key.slice(prefix.length),
      );
      return [
        {
          purpose: body.purpose,
          started: r.startedAtMs,
          finished: r.finishedAtMs,
          identities: body.items.map(
            ({ identity }) =>
              identity.owner + "/" + toExtensionTypePlural(identity.type) + "/" + identity.name,
          ),
        },
      ];
    });
  const registry = Effect.fnUntraced(function* (size: 25 | 50, api: string) {
    const f = yield* startMixedWorkspaceFixture(registryRoot, size, 0);
    const seed = path.join(scratch, String(size));
    const profile = yield* campaignProxy(api, seed, f.registry.url, "typical");
    if (!profile.registryOrigin || profile.profile !== "typical")
      return yield* fixtureFailure("Missing typical latency profile");
    jsonFile(path.join(output, String(size) + "-proxy.json"), profile);
    emptySample(sample);
    f.writeSettings(sample.workspace, profile.registryOrigin);
    yield* setup(["sync", "--accept-execution-changes"]);
    yield* setup(["update", "--accept-execution-changes"]);
    copy(sample.workspace, path.join(seed, "workspace"));
    copy(sample.home, path.join(seed, "home"));
    const scenarios: readonly Scenario[] = Object.values(workspaceUpdates);
    for (const s of scenarios) {
      let expected: string | undefined;
      const pairs = size === 50 && !s.release ? 5 : 0;
      for (let round = 0; round <= pairs; round++) {
        const diagnostic = round === 0;
        for (const arm of round % 2 === 0 ? backward : forward) {
          const dir = path.join(output, String(size), s.id, String(round), arm);
          fs.mkdirSync(dir, { recursive: true });
          yield* resetForTrial(sample, seed, registryRoot, f, size, s, setup);
          const before = workspaceState(f, sample.workspace);
          f.registry.reset(diagnostic);
          const child = yield* invoke(
            arm,
            s.args,
            diagnostic ? path.join(dir, "receipt.json") : undefined,
          );
          const after = workspaceState(f, sample.workspace, "outcome");
          const outcome = verifyOutcome(f, s, before, after, child.stdout);
          requireCleanProjections(outcome.danglingSkillLinks);
          const wire = readDocument(child.stdout);
          if (wire.mode !== (s.args.includes("--preview") ? "preview" : "apply"))
            return yield* fixtureFailure("Unexpected mode");
          const decision = {
            outcome,
            packages: after.packages,
            counts: wire.result.counts,
            units: wire.result.units.map((unit: { id: string; state: string }) => [
              unit.id,
              unit.state,
            ]),
          };
          const signature = digest(JSON.stringify(decision));
          if (expected !== undefined && expected !== signature)
            return yield* fixtureFailure("Arms disagree: " + dir);
          expected = signature;
          jsonFile(path.join(dir, "result.json"), {
            arm,
            size,
            scenario: s.id,
            round,
            diagnostic,
            ms: child.ms,
            signature,
            argv: child.argv,
            ...decision,
          });
          if (diagnostic) {
            const schedule = resolutionSchedule(f.registry.timeline());
            jsonFile(path.join(dir, "schedule.json"), schedule);
            if (arm === "candidate") {
              const select = schedule.filter((r) => r.purpose === "select");
              const admissions = schedule.filter((r) => r.purpose === "authorize-exact");
              const sizes = (requests: typeof schedule) =>
                JSON.stringify(requests.map((r) => r.identities.length));
              const observed =
                " (metadata batches " +
                sizes(select) +
                ", exact admission batches " +
                sizes(admissions) +
                "): " +
                dir;
              // Unchanged selections settle without exposure, so they admit no exact
              // content. A material change admits the content it exposes.
              if ((s.release === undefined) !== (admissions.length === 0))
                return yield* fixtureFailure("Unexpected admission schedule" + observed);
              // Declared identities are observed together. Pack members follow once.
              if (
                select.length !== 2 ||
                select[0]?.identities.length !== f.direct.length ||
                select[0].identities.some((id) => !f.direct.includes(id))
              )
                return yield* fixtureFailure("Unexpected metadata schedule" + observed);
            }
          }
        }
      }
    }
    if (size === 25) {
      const scenario = workspaceUpdates.current;
      for (const fault of ["unavailable-pack", "publisher-conflict"] as const) {
        yield* resetForTrial(sample, seed, registryRoot, f, size, scenario, setup);
        const subject = fault === "unavailable-pack" ? f.pack : f.actionTarget.skills;
        const index = path.join(
          registryRoot,
          "registry-" + size,
          "extensions",
          subject,
          "index.json",
        );
        yield* Effect.acquireUseRelease(
          files.readFile(index),
          (original) =>
            Effect.gen(function* () {
              if (fault === "unavailable-pack") fs.unlinkSync(index);
              else {
                const data = Schema.decodeUnknownSync(
                  Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
                )(new TextDecoder().decode(original));
                fs.writeFileSync(
                  index,
                  JSON.stringify({ ...data, publisherBindingId: "hbnd_competing" }),
                );
              }
              const lock = fs.readFileSync(path.join(sample.workspace, "axm.lock"));
              f.registry.reset(true);
              const child = yield* runMixedCli(
                { binary: binaries.candidate },
                sample,
                scenario.args,
              );
              const schedule = resolutionSchedule(f.registry.timeline());
              const document = readDocument(child.stdout);
              jsonFile(path.join(output, fault + ".json"), {
                scenario: scenario.id,
                argv: child.argv,
                schedule,
                document,
              });
              if (
                document.outcome !== (fault === "publisher-conflict" ? "blocked" : "failed") ||
                document.result.counts["committed"] !== 0 ||
                !fs.readFileSync(path.join(sample.workspace, "axm.lock")).equals(lock)
              )
                return yield* fixtureFailure("Refusal was not preserved: " + fault);
              if (fault === "unavailable-pack") {
                const exclusive = (f.packMembers[f.pack] ?? []).filter(
                  (id) => !(f.packMembers[f.otherPack] ?? []).includes(id),
                );
                if (schedule.some((r) => r.identities.some((id) => exclusive.includes(id))))
                  return yield* fixtureFailure("Unavailable Pack exposed an exclusive member");
              }
            }),
          (original) => files.writeFile(index, original),
        );
      }
    }
  }, Effect.scoped);
  console.log("Source comparison", output);
  jsonFile(path.join(output, "host.json"), {
    revision,
    platform: os.platform(),
    arch: os.arch(),
    binaries: Object.fromEntries(
      forward.map((arm) => [arm, digest(fs.readFileSync(binaries[arm]))]),
    ),
  });
  const suite = process.env["AXM_RESOLUTION_SUITE"];
  if (suite !== "git") {
    const api = yield* startQualityController;
    for (const size of [25, 50] as const) yield* registry(size, api);
  }
  if (suite !== "registry") yield* compareGit(path.join(scratch, "git"), output, binaries);
});
NodeRuntime.runMain(
  main.pipe(Effect.scoped, Effect.provide([NodeServices.layer, FetchHttpClient.layer])),
);
