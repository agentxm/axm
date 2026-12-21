import { fileURLToPath } from "node:url";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import {
  aggregateRound,
  Cases,
  helpArguments,
  Observation,
  observationsText,
  outputRoot,
  parseTrialArguments,
  replaceRound,
  roundDirectory,
  Transcript,
  transcriptsText,
  within,
} from "../benchmarks/skill-routing-trial.js";

const required = ["--output", "/tmp/trial", "--round", "held-out", "--model", "claude-opus-5-5"];
const record = fileURLToPath(
  new URL("../benchmarks/evidence/axm-rename-routing/", import.meta.url),
);

describe("skill routing trial", () => {
  it.effect("requires an explicit model, round, and cases, and bounds every count", () =>
    Effect.gen(function* () {
      expect(yield* parseTrialArguments([...required, "--cases", "c7,c8"])).toEqual({
        output: "/tmp/trial",
        round: "held-out",
        model: "claude-opus-5-5",
        cases: ["c7", "c8"],
        arms: ["previous", "none", "reduced"],
        repetitions: 5,
        firstRepetition: 1,
        concurrency: 6,
        record: false,
      });
      for (const rejected of [
        required,
        [...required.slice(0, 4), "--cases", "c7"],
        [...required, "--cases", "../c7"],
        [...required, "--cases", "c7", "--arms", "full"],
        [...required, "--cases", "c7", "--repetitions", "0"],
        [...required, "--cases", "c7", "--concurrency", "2.5"],
        [...required, "--cases", "c7", "--round", "a/b"],
        [...required, "--cases", "c7", "--model", "opus; rm"],
        [...required, "--cases", "c7", "--unknown"],
      ])
        expect(yield* Effect.flip(parseTrialArguments(rejected))).toMatchObject({
          _tag: "TrialFailed",
        });
    }),
  );

  it.effect("keeps output outside the repository and every file beneath its root", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const scratch = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const repository = path.join(scratch, "repository");
      yield* fs.makeDirectory(path.join(repository, "kept"), { recursive: true });
      yield* fs.symlink(path.join(repository, "kept"), path.join(scratch, "link"));

      const inside = path.join(repository, "benchmarks", "out");
      const linked = path.join(scratch, "link");
      for (const refused of [repository, inside, linked, path.join(linked, "sub", "deeper")])
        expect(yield* Effect.flip(outputRoot(repository, refused))).toMatchObject({
          _tag: "TrialFailed",
        });
      expect(yield* fs.exists(inside)).toBe(false);
      expect(yield* fs.readDirectory(path.join(repository, "kept"))).toEqual([]);

      const root = yield* outputRoot(repository, path.join(scratch, "elsewhere", "..", "out"));
      expect(root).toBe(path.join(scratch, "out"));
      expect(yield* within(root, "round/plan-c7-none-1.json")).toBe(
        path.join(root, "round", "plan-c7-none-1.json"),
      );
      for (const escaping of ["../repository/kept", "round/../../x", path.join(repository, "x")])
        expect(yield* Effect.flip(within(root, escaping))).toMatchObject({ _tag: "TrialFailed" });

      expect(yield* roundDirectory(root, "round")).toBe(path.join(root, "round"));
      yield* fs.symlink(path.join(repository, "kept"), path.join(root, "elsewhere"));
      expect(yield* Effect.flip(roundDirectory(root, "elsewhere"))).toMatchObject({
        _tag: "TrialFailed",
      });
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it("serves only root, topic, and command help", () => {
    for (const [request, args] of [
      ["axm --help", ["--help"]],
      ["axm help", ["help"]],
      ["axm help publish", ["help", "publish"]],
      ["axm visibility set --help", ["visibility", "set", "--help"]],
    ] as const)
      expect(helpArguments(request)).toEqual(Option.some(args));
    for (const request of [
      "",
      "axm",
      "bun --help",
      "axm publish",
      "axm help publish extra",
      "axm help --json",
      "axm view @acme/skills/x --help",
      "axm publish --registry internal --help",
      "axm a b c d --help",
    ])
      expect(helpArguments(request)).toEqual(Option.none());
  });

  it("aggregates a round in case order and replaces only that round's rows", () => {
    const plan = (id: string, arm: "none" | "reduced", helpRequests: readonly string[]) => ({
      case: id,
      arm,
      repetition: 1,
      helpRequests,
      helpCharacters: 40,
      skillCharacters: arm === "none" ? 0 : 9,
      plan: "PLAN \u{1f600}",
      turnModels: [["m"], ["m"]],
    });
    const score = { blindId: "b", criteria: [1, 0.5] as const, authority: 1, notes: "n" } as const;
    const rows = aggregateRound(
      "later",
      ["c2", "c10"],
      [
        { plan: plan("c10", "none", []), score: { ...score, scorerModels: ["m"] } },
        {
          plan: plan("c2", "reduced", ["axm help publish"]),
          score: { ...score, scorerModels: [] },
        },
        { plan: plan("c2", "none", ["axm --help"]), score: { ...score, scorerModels: ["m"] } },
      ],
    );
    expect(rows.observations.map((row) => [row.case, row.arm, row.openedPublishTopic])).toEqual([
      ["c2", "none", false],
      ["c2", "reduced", true],
      ["c10", "none", false],
    ]);
    expect(rows.observations[0]).toMatchObject({
      round: "later",
      criteria: [1, 0.5],
      scorerNotes: "n",
      planCharacters: 6,
      finalTurnModels: ["m"],
    });
    expect(rows.transcripts.map((row) => Object.keys(row))).toContainEqual([
      "round",
      "case",
      "arm",
      "repetition",
      "blindId",
      "helpRequests",
      "plan",
    ]);
    const retained = [{ round: "first" }, { round: "later", stale: true }, { round: "other" }];
    expect(replaceRound(retained, "later", [{ round: "later" }])).toEqual([
      { round: "first" },
      { round: "other" },
      { round: "later" },
    ]);
  });

  it.effect("rewrites the retained record byte for byte", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const observations = yield* fs.readFileString(path.join(record, "observations.json"));
      const transcripts = yield* fs.readFileString(path.join(record, "transcripts.jsonl"));
      const rows = yield* Schema.decodeUnknownEffect(
        Schema.fromJsonString(Schema.Array(Observation)),
      )(observations);
      expect(observationsText(rows) === observations).toBe(true);
      const lines = yield* Effect.forEach(transcripts.split("\n").filter(Boolean), (entry) =>
        Schema.decodeUnknownEffect(Schema.fromJsonString(Transcript))(entry),
      );
      expect(transcriptsText(lines) === transcripts).toBe(true);

      // Every retained row names a case the record still defines.
      const cases = yield* fs
        .readFileString(path.join(record, "cases.json"))
        .pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Cases))));
      expect(rows.filter((row) => cases[row.case] === undefined)).toEqual([]);
      expect(rows.length).toBe(lines.length);
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});
