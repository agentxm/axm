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
import { controlNetwork } from "../scripts/registry-network/control.js";
import { startMixedWorkspaceFixture } from "./mixed-workspace-fixture.js";
import { gitRevision, jsonFile, runMixedCli } from "./mixed-workspace-process.js";
import { copy, emptySample, resetForTrial } from "./mixed-workspace-reset.js";
import {
  requireCleanProjections,
  verifyOutcome,
  workspaceState,
  type Scenario,
} from "./mixed-workspace-scenarios.js";
import { compareGit } from "./source-resolution-git.js";
import { availablePort, startQualityController } from "./quality-proxy-server.js";

const base = process.env["AXM_BASELINE_BINARY"];
if (!base) throw new Error("Set AXM_BASELINE_BINARY to the compiled baseline executable");
const binaries = {
  baseline: fs.realpathSync(base),
  candidate: fs.realpathSync(resolveBinaryPath(process.env)),
};
const output = fs.mkdtempSync(path.join(path.dirname(binaries.baseline), "comparison-"));
const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "axm-resolution-")));
const sample = {
  workspace: path.join(scratch, "trial/workspace"),
  home: path.join(scratch, "trial/home"),
};
const registryRoot = path.join(scratch, "registry");
const revision = gitRevision(".");
const digest = (content: Buffer | string) => createHash("sha256").update(content).digest("hex");
const forward = ["baseline", "candidate"] as const;
const backward = ["candidate", "baseline"] as const;
type Arm = (typeof forward)[number];
const invoke = async (arm: Arm, args: readonly string[], receipt?: string) => {
  const result = await Effect.runPromise(
    runMixedCli(
      { binary: binaries[arm] },
      sample,
      args,
      receipt ? { receipt, revision } : undefined,
    ),
  );
  if (result.code !== 0)
    throw new Error(args.join(" ") + " failed: " + result.stderr + result.stdout);
  return result;
};
const setup = async (args: readonly string[]) => {
  await invoke("baseline", args);
};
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
async function registry(size: 25 | 50, api: string) {
  const f = await startMixedWorkspaceFixture(registryRoot, size, 0);
  const seed = path.join(scratch, String(size));
  const proxy = (action: "start" | "stop", port?: number) =>
    Effect.runPromise(
      controlNetwork({
        action,
        api,
        worktree: seed,
        profile: "typical",
        upstream: f.registry.url,
        ...(port ? { port } : {}),
      }).pipe(Effect.provide(FetchHttpClient.layer)),
    );
  try {
    const profile = await proxy("start", await availablePort("::1"));
    if (!profile.registryOrigin || profile.profile !== "typical")
      throw new Error("Missing typical latency profile");
    jsonFile(path.join(output, String(size) + "-proxy.json"), profile);
    emptySample(sample);
    f.writeSettings(sample.workspace, profile.registryOrigin);
    await setup(["sync", "--accept-execution-changes"]);
    await setup(["update", "--accept-execution-changes"]);
    copy(sample.workspace, path.join(seed, "workspace"));
    copy(sample.home, path.join(seed, "home"));
    const scenarios: readonly Scenario[] = [
      { id: "update/current", args: ["update", "--accept-execution-changes"] },
      { id: "update/preview", args: ["update", "--preview"] },
      {
        id: "update/membership",
        args: ["update", "--accept-execution-changes"],
        release: "membership",
      },
    ];
    for (const s of scenarios) {
      let expected: string | undefined;
      const pairs = size === 50 && !s.release ? 5 : 0;
      for (let round = 0; round <= pairs; round++) {
        const diagnostic = round === 0;
        for (const arm of round % 2 === 0 ? backward : forward) {
          const dir = path.join(output, String(size), s.id, String(round), arm);
          fs.mkdirSync(dir, { recursive: true });
          await resetForTrial(sample, seed, registryRoot, f, size, s, setup);
          const before = workspaceState(f, sample.workspace);
          f.registry.reset(diagnostic);
          const child = await invoke(
            arm,
            s.args,
            diagnostic ? path.join(dir, "receipt.json") : undefined,
          );
          const after = workspaceState(f, sample.workspace, "outcome");
          const outcome = verifyOutcome(f, s, before, after, child.stdout);
          requireCleanProjections(outcome.danglingSkillLinks);
          if (
            !s.release &&
            (after.lockHash !== before.lockHash || after.settingsHash !== before.settingsHash)
          )
            throw new Error("Current operation changed durable state");
          const wire = readDocument(child.stdout);
          if (wire.mode !== (s.id === "update/preview" ? "preview" : "apply"))
            throw new Error("Unexpected mode");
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
            throw new Error("Arms disagree: " + dir);
          expected = signature;
          jsonFile(path.join(dir, "result.json"), {
            arm,
            size,
            scenario: s.id,
            round,
            diagnostic,
            ms: child.ms,
            signature,
            outcome,
          });
          if (diagnostic) {
            const schedule = resolutionSchedule(f.registry.timeline());
            jsonFile(path.join(dir, "schedule.json"), schedule);
            const select = schedule.filter((r) => r.purpose === "select");
            if (
              arm === "candidate" &&
              (select.length !== 2 ||
                select[0]?.identities.length !== f.direct.length ||
                select[0].identities.some((id) => !f.direct.includes(id)) ||
                !schedule.some((r) => r.purpose === "authorize-exact"))
            )
              throw new Error("Unexpected metadata or admission schedule: " + dir);
          }
        }
      }
    }
    if (size === 25) {
      const scenario: Scenario = { id: "update/current", args: ["update", "--preview"] };
      for (const fault of ["unavailable-pack", "publisher-conflict"] as const) {
        await resetForTrial(sample, seed, registryRoot, f, size, scenario, setup);
        const subject = fault === "unavailable-pack" ? f.pack : f.actionTarget.skills;
        const index = path.join(
          registryRoot,
          "registry-" + size,
          "extensions",
          subject,
          "index.json",
        );
        const original = fs.readFileSync(index);
        try {
          if (fault === "unavailable-pack") fs.unlinkSync(index);
          else {
            const data = Schema.decodeUnknownSync(
              Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown)),
            )(original.toString());
            fs.writeFileSync(
              index,
              JSON.stringify({ ...data, publisherBindingId: "hbnd_competing" }),
            );
          }
          const lock = fs.readFileSync(path.join(sample.workspace, "axm.lock"));
          f.registry.reset(true);
          const child = await Effect.runPromise(
            runMixedCli({ binary: binaries.candidate }, sample, [
              "update",
              "--accept-execution-changes",
            ]),
          );
          const schedule = resolutionSchedule(f.registry.timeline());
          const document = readDocument(child.stdout);
          jsonFile(path.join(output, fault + ".json"), { schedule, document });
          if (
            document.outcome !== (fault === "publisher-conflict" ? "blocked" : "failed") ||
            document.result.counts["committed"] !== 0 ||
            !fs.readFileSync(path.join(sample.workspace, "axm.lock")).equals(lock)
          )
            throw new Error("Refusal was not preserved: " + fault);
          if (fault === "unavailable-pack") {
            const exclusive = (f.packMembers[f.pack] ?? []).filter(
              (id) => !(f.packMembers[f.otherPack] ?? []).includes(id),
            );
            if (schedule.some((r) => r.identities.some((id) => exclusive.includes(id))))
              throw new Error("Unavailable Pack exposed an exclusive member");
          }
        } finally {
          fs.writeFileSync(index, original);
        }
      }
    }
  } finally {
    try {
      await proxy("stop");
    } finally {
      await f.registry.close();
    }
  }
}
console.log("Source comparison", output);
jsonFile(path.join(output, "host.json"), {
  revision,
  platform: os.platform(),
  arch: os.arch(),
  binaries: Object.fromEntries(forward.map((arm) => [arm, digest(fs.readFileSync(binaries[arm]))])),
});
const controller = await startQualityController();
try {
  const suite = process.env["AXM_RESOLUTION_SUITE"];
  if (suite !== "git") for (const size of [25, 50] as const) await registry(size, controller.api);
  if (suite !== "registry") await compareGit(path.join(scratch, "git"), output, binaries);
} finally {
  await controller.close();
  fs.rmSync(scratch, { recursive: true, force: true });
}
