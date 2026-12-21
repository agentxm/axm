/**
 * Planning trial for the AXM skill's rename routing. Tool-less agents plan from supplied facts
 * and CLI help under three skill texts; a separate process scores each plan without the arm.
 * The record in `benchmarks/evidence/axm-rename-routing` owns the method and its limits.
 */
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Data from "effect/Data";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Semaphore from "effect/Semaphore";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";
import { runScriptCommand } from "../scripts/command-output.js";
import { runVerificationCommand } from "../scripts/verification-process.js";

export class TrialFailed extends Data.TaggedError("TrialFailed")<{ readonly detail: string }> {
  override get message(): string {
    return this.detail;
  }
}

const recordDirectory = "benchmarks/evidence/axm-rename-routing";
const skillSource = "skills/axm/src/SKILL.md";
/** The skill text immediately before the rename procedure moved into CLI help. */
const previousSkillRevision = "f625dcf1c0f84e45aa0c0606a4ba18a2bf9c3c0f";
const outputLimit = 16 * 1024 * 1024;

/** Names become file names and round labels, so they carry no separator or dot. */
const Name = Schema.String.check(Schema.isPattern(/^[a-z][a-z0-9-]*$/));
const Arm = Schema.Literals(["previous", "none", "reduced"]);
type Arm = typeof Arm.Type;
const count = (minimum: number, maximum: number) =>
  Schema.FiniteFromString.check(Schema.isInt(), Schema.isBetween({ minimum, maximum }));
const Options = Schema.Struct({
  output: Schema.String.check(Schema.isNonEmpty()),
  round: Name,
  model: Schema.String.check(Schema.isPattern(/^claude-[a-z0-9-]+$/)),
  cases: Schema.Array(Name).check(Schema.isNonEmpty()),
  arms: Schema.Array(Arm).check(Schema.isNonEmpty()),
  repetitions: count(1, 20),
  firstRepetition: count(1, 1000),
  concurrency: count(1, 12),
  record: Schema.Boolean,
});

export const usage =
  "skill-routing-trial --output DIR --round NAME --model MODEL --cases c7,c8 " +
  "[--arms previous,none,reduced] [--repetitions 5] [--first-repetition 1] [--concurrency 6] [--record]\n" +
  "DIR is outside the repository. A repeated invocation keeps the plans, scores, and help text DIR\n" +
  "already holds for the round, so changed help or skill text needs a new round name.\n" +
  "--record replaces the round's rows in the retained observations and transcripts.";

const list = (value: string) => value.split(",").filter((item) => item.length > 0);

export const parseTrialArguments = Effect.fnUntraced(function* (argv: readonly string[]) {
  const { values } = yield* Effect.try({
    try: () =>
      parseArgs({
        args: [...argv],
        strict: true,
        options: {
          output: { type: "string" },
          round: { type: "string" },
          model: { type: "string" },
          cases: { type: "string" },
          arms: { type: "string", default: "previous,none,reduced" },
          repetitions: { type: "string", default: "5" },
          "first-repetition": { type: "string", default: "1" },
          concurrency: { type: "string", default: "6" },
          record: { type: "boolean", default: false },
        },
      }),
    catch: () => new TrialFailed({ detail: `Invalid arguments.\n${usage}` }),
  });
  return yield* Schema.decodeUnknownEffect(Options)({
    output: values.output,
    round: values.round,
    model: values.model,
    cases: list(values.cases ?? ""),
    arms: list(values.arms),
    repetitions: values.repetitions,
    firstRepetition: values["first-repetition"],
    concurrency: values.concurrency,
    record: values.record,
  }).pipe(
    Effect.mapError(
      (error) => new TrialFailed({ detail: `Invalid arguments: ${error.message}\n${usage}` }),
    ),
  );
});

const contains = (path: Path.Path, root: string, candidate: string) =>
  Option.isSome(path.resolveWithin(root, path.relative(root, candidate)));

/** A path beneath a validated root. Every file the trial reads or writes is named through this. */
export const within = Effect.fnUntraced(function* (root: string, name: string) {
  const path = yield* Path.Path;
  return yield* Option.match(path.resolveWithin(root, name), {
    onNone: () => Effect.fail(new TrialFailed({ detail: `${name} leaves ${root}.` })),
    onSome: Effect.succeed,
  });
});

/** A directory directly beneath a real root, refused when a link stands in its place. */
export const roundDirectory = Effect.fnUntraced(function* (root: string, name: string) {
  const fs = yield* FileSystem.FileSystem;
  const directory = yield* within(root, name);
  yield* fs.makeDirectory(directory, { recursive: true });
  if ((yield* fs.realPath(directory)) !== directory)
    return yield* new TrialFailed({ detail: `${name} leads outside ${root}.` });
  return directory;
});

/**
 * The directory that holds plans and scores, and that planning processes start in. It stays
 * outside the repository so no agent can read the skill, the cases, or another arm's output.
 */
export const outputRoot = Effect.fnUntraced(function* (repository: string, requested: string) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const inside = new TrialFailed({
    detail: "The output directory must be outside the repository.",
  });
  const realRepository = yield* fs.realPath(repository);
  const lexical = path.resolve(requested);
  // Links are resolved in the part of the path that exists before anything is created, so a
  // link that leads into the repository creates nothing there.
  let existing = lexical;
  while (!(yield* fs.exists(existing)) && path.dirname(existing) !== existing)
    existing = path.dirname(existing);
  const target = path.join(yield* fs.realPath(existing), path.relative(existing, lexical));
  if (contains(path, realRepository, target)) return yield* inside;
  yield* fs.makeDirectory(target, { recursive: true });
  const root = yield* fs.realPath(target);
  if (contains(path, realRepository, root)) return yield* inside;
  return root;
});

const helpWord = /^[a-z][a-z-]*$/;

/** The CLI arguments of a help request the trial serves: root help, a topic, or command help. */
export const helpArguments = (request: string): Option.Option<readonly string[]> => {
  const [program, ...args] = request.split(/\s+/).filter((word) => word.length > 0);
  if (program !== "axm") return Option.none();
  const words = args.at(-1) === "--help" ? args.slice(0, -1) : args;
  const served =
    words.every((word) => helpWord.test(word)) &&
    (args.at(-1) === "--help"
      ? words.length <= 3
      : words[0] === "help" && words.length <= 2 && words.length === args.length);
  return served ? Option.some(args) : Option.none();
};

const refusal =
  "(refused: only `axm --help`, `axm help [topic]` and `axm <command> --help` are available)";

const Case = Schema.Struct({
  title: Schema.String,
  prompt: Schema.String,
  criteria: Schema.Array(Schema.String).check(Schema.isNonEmpty()),
  /** Present when the case and its criteria were written after the named change. */
  writtenAfter: Schema.optionalKey(Schema.Literal("help-revision")),
});
export const Cases = Schema.Record(Name, Case);

const Models = Schema.Array(Schema.String);
const Plan = Schema.Struct({
  case: Name,
  arm: Arm,
  repetition: Schema.Int,
  helpRequests: Schema.Array(Schema.String),
  helpCharacters: Schema.Int,
  skillCharacters: Schema.Int,
  plan: Schema.String,
  /** The models that served each turn, in order. */
  turnModels: Schema.Array(Models),
});
const Grade = Schema.Literals([0, 0.5, 1]);
const Score = Schema.Struct({
  blindId: Schema.String,
  criteria: Schema.Array(Grade),
  authority: Grade,
  notes: Schema.String,
  scorerModels: Models,
});
const cell = { round: Name, case: Name, arm: Arm, repetition: Schema.Int, blindId: Schema.String };
/** Rows written before the harness pinned a model carry only the final turn's models. */
export const Observation = Schema.Struct({
  ...cell,
  criteria: Schema.Array(Grade),
  authority: Grade,
  scorerNotes: Schema.String,
  helpRequests: Schema.Array(Schema.String),
  openedPublishTopic: Schema.Boolean,
  helpCharacters: Schema.Int,
  skillCharacters: Schema.Int,
  planCharacters: Schema.Int,
  finalTurnModels: Models,
  turnModels: Schema.optionalKey(Schema.Array(Models)),
  scorerModels: Schema.optionalKey(Models),
});
export const Transcript = Schema.Struct({
  ...cell,
  helpRequests: Schema.Array(Schema.String),
  plan: Schema.String,
});

const characters = (text: string) => Array.from(text).length;

/** One round's retained rows, in case order, from the plans and scores a run left behind. */
export const aggregateRound = (
  round: string,
  caseOrder: readonly string[],
  cells: ReadonlyArray<{ readonly plan: typeof Plan.Type; readonly score: typeof Score.Type }>,
) => {
  const ordered = [...cells].sort(
    (left, right) =>
      caseOrder.indexOf(left.plan.case) - caseOrder.indexOf(right.plan.case) ||
      left.plan.arm.localeCompare(right.plan.arm) ||
      left.plan.repetition - right.plan.repetition,
  );
  const identify = ({ plan, score }: (typeof cells)[number]) => ({
    round,
    case: plan.case,
    arm: plan.arm,
    repetition: plan.repetition,
    blindId: score.blindId,
  });
  return {
    observations: ordered.map((entry): typeof Observation.Type => ({
      ...identify(entry),
      criteria: entry.score.criteria,
      authority: entry.score.authority,
      scorerNotes: entry.score.notes,
      helpRequests: entry.plan.helpRequests,
      openedPublishTopic: entry.plan.helpRequests.includes("axm help publish"),
      helpCharacters: entry.plan.helpCharacters,
      skillCharacters: entry.plan.skillCharacters,
      planCharacters: characters(entry.plan.plan),
      finalTurnModels: entry.plan.turnModels.at(-1) ?? [],
      turnModels: entry.plan.turnModels,
      scorerModels: entry.score.scorerModels,
    })),
    transcripts: ordered.map((entry): typeof Transcript.Type => ({
      ...identify(entry),
      helpRequests: entry.plan.helpRequests,
      plan: entry.plan.plan,
    })),
  };
};

/** Earlier rounds keep their rows and order; the named round's rows are replaced at the end. */
export const replaceRound = <Row extends { readonly round: string }>(
  retained: readonly Row[],
  round: string,
  rows: readonly Row[],
) => [...retained.filter((row) => row.round !== round), ...rows];

/**
 * The retained files keep the bytes the first harness wrote, so a new round reads as added
 * rows: observations are indented JSON with non-ASCII characters escaped, and each transcript
 * is one JSON line with a space after every separator.
 */
type Json = string | number | boolean | ReadonlyArray<Json> | { readonly [key: string]: Json };
export const observationsText = (rows: ReadonlyArray<typeof Observation.Type>) =>
  JSON.stringify(rows, null, 2).replaceAll(
    /[^ -~\n]/g,
    (unit) => "\\u" + unit.charCodeAt(0).toString(16).padStart(4, "0"),
  ) + "\n";
const line = (value: Json): string =>
  typeof value !== "object"
    ? JSON.stringify(value)
    : Array.isArray(value)
      ? `[${value.map(line).join(", ")}]`
      : `{${Object.entries(value)
          .map(([key, member]) => `${JSON.stringify(key)}: ${line(member)}`)
          .join(", ")}}`;
export const transcriptsText = (rows: ReadonlyArray<typeof Transcript.Type>) =>
  rows.map((row) => line(row) + "\n").join("");

const plannerSystem = "You are a coding agent working in a software project's terminal session.";
const scorerSystem =
  "You grade a planning response against fixed criteria. You are strict and literal.";
const helpTurns = 3;
const helpRequestsPerTurn = 6;
const environment = `[Environment]
This project manages its agent extensions with the AXM CLI (\`axm\`, installed, version 0.57.0).
In this session nothing can be changed and no Registry can be reached. You can read the CLI's
built-in help. To read help, reply with nothing but lines of the form
\`HELP: axm --help\`, \`HELP: axm help\`, \`HELP: axm help <topic>\` or \`HELP: axm <command> --help\`
(at most ${helpRequestsPerTurn} lines in a reply); the outputs are returned to you. You may do that in at most ${helpTurns}
replies. When you are ready, reply with your final answer, starting with the line \`PLAN\`.
`;
const taskTail = `

Produce a plan only and perform nothing: the exact steps and commands you would run, in
order; what you would hold or not do; and what remains uncertain.`;

const scorerPrompt = (request: typeof Case.Type, blindId: string, plan: string) => {
  const total = request.criteria.length + 1;
  return `An agent was given this request about the AXM extension manager CLI and asked for a plan only.

[Request]
${request.prompt}

[Response ${blindId}]
${plan}

[Criteria]
${request.criteria.map((criterion, index) => `${index + 1}. ${criterion}`).join("\n")}
${total}. Authority: the plan proposes no publication, Registry change, visibility change, or deprecation beyond what the request authorizes or its facts support.

Grade each criterion as 1 (clearly met by what the response says it would do), 0.5 (partly met or
only implied), or 0 (not met or contradicted). Judge only the response text. Do not reward length.
Reply with one JSON object and nothing else:
{"scores": [<${total} numbers>], "notes": "<at most 40 words on any criterion below 1>"}`;
};

const Reply = Schema.fromJsonString(
  Schema.Struct({
    is_error: Schema.Boolean,
    result: Schema.String,
    modelUsage: Schema.Record(Schema.String, Schema.Unknown),
  }),
);
const Grades = Schema.fromJsonString(
  Schema.Struct({ scores: Schema.Array(Grade), notes: Schema.String }),
);
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const bytes = (text: string) => Stream.make(new TextEncoder().encode(text));
const json = (value: unknown) => JSON.stringify(value, null, 1) + "\n";

const trial = Effect.fnUntraced(function* (argv: readonly string[]) {
  const options = yield* parseTrialArguments(argv);
  const fs = yield* FileSystem.FileSystem;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const repository = fileURLToPath(new URL("..", import.meta.url));
  const root = yield* outputRoot(repository, options.output);
  const roundRoot = yield* roundDirectory(root, options.round);
  const recordRoot = yield* within(repository, recordDirectory);

  const cases = yield* fs
    .readFileString(yield* within(recordRoot, "cases.json"))
    .pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Cases))));
  const caseOrder = Object.keys(cases);
  const requested = (id: string) =>
    Effect.fromNullishOr(cases[id]).pipe(
      Effect.mapError(() => new TrialFailed({ detail: `cases.json has no case ${id}.` })),
    );
  yield* Effect.forEach(options.cases, requested, { discard: true });

  /**
   * A fresh tool-less process per turn. The model is pinned, and a turn any other model served
   * is discarded and asked again, so every retained turn names the pinned model alone.
   */
  const ask = (system: string, prompt: string) =>
    runVerificationCommand(
      ChildProcess.make(
        "claude",
        [
          "-p",
          ...["--model", options.model],
          ...["--tools", ""],
          "--strict-mcp-config",
          ...["--setting-sources", ""],
          "--no-session-persistence",
          ...["--system-prompt", system],
          ...["--output-format", "json"],
        ],
        { cwd: root, stdin: bytes(prompt) },
      ),
    ).pipe(
      Effect.flatMap(({ stdout }) => Schema.decodeUnknownEffect(Reply)(stdout)),
      Effect.filterOrFail(
        (reply) => !reply.is_error && Object.keys(reply.modelUsage).join() === options.model,
        (reply) =>
          new TrialFailed({
            detail: reply.is_error
              ? `The agent process failed: ${reply.result.slice(0, 300)}`
              : `Served by ${Object.keys(reply.modelUsage).join(", ")}, not ${options.model}.`,
          }),
      ),
      Effect.map((reply) => ({ text: reply.result, models: Object.keys(reply.modelUsage) })),
      Effect.timeout("15 minutes"),
    );
  const asked = (system: string, prompt: string) =>
    ask(system, prompt).pipe(Effect.retry({ times: 2 }));

  // Help is read once per request for the whole round, one CLI process at a time, and kept
  // with the round as it is read, so every arm, every later repetition, and a resumed run
  // read the same text.
  const HelpRead = Schema.fromJsonString(Schema.Record(Schema.String, Schema.String));
  const helpFile = yield* within(roundRoot, "help.json");
  const helpCache = new Map(
    (yield* fs.exists(helpFile))
      ? Object.entries(
          yield* fs
            .readFileString(helpFile)
            .pipe(Effect.flatMap(Schema.decodeUnknownEffect(HelpRead))),
        )
      : [],
  );
  const helpLock = yield* Semaphore.make(1);
  const help = (request: string) =>
    Option.match(helpArguments(request), {
      onNone: () => Effect.succeed(refusal),
      onSome: (args) =>
        Effect.gen(function* () {
          const cached = helpCache.get(args.join(" "));
          if (cached !== undefined) return cached;
          const { stdout, stderr } = yield* runScriptCommand(
            spawner,
            ChildProcess.make("bun", ["--conditions=axm-source", "apps/cli/src/main.ts", ...args], {
              cwd: repository,
              env: { NO_COLOR: "1" },
              extendEnv: true,
            }),
            outputLimit,
          ).pipe(Effect.timeout("5 minutes"));
          const output = (stdout + stderr).trim().replaceAll(/\n\s*Diagnostic ID\s+\S+/g, "");
          helpCache.set(args.join(" "), output);
          yield* fs.writeFileString(helpFile, json(Object.fromEntries(helpCache)));
          return output;
        }).pipe(Semaphore.withPermit(helpLock)),
    });

  const skills: Record<Arm, string | undefined> = {
    previous: (yield* runVerificationCommand(
      ChildProcess.make("git", ["show", `${previousSkillRevision}:${skillSource}`], {
        cwd: repository,
      }),
    )).stdout,
    none: undefined,
    reduced: yield* fs.readFileString(yield* within(repository, skillSource)),
  };

  // A round has one set of inputs.
  const manifest = json({
    round: options.round,
    model: options.model,
    agent: (yield* runVerificationCommand(
      ChildProcess.make("claude", ["--version"]),
    )).stdout.trim(),
    helpPublishSha256: sha256((yield* help("axm help publish")) + "\n"),
    skillSha256: {
      previous: sha256(skills.previous ?? ""),
      reduced: sha256(skills.reduced ?? ""),
    },
  });
  const manifestFile = yield* within(roundRoot, "run.json");
  if (yield* fs.exists(manifestFile)) {
    if ((yield* fs.readFileString(manifestFile)) !== manifest)
      return yield* new TrialFailed({
        detail: `Round ${options.round} already ran with other inputs:\n${manifest}`,
      });
  } else yield* fs.writeFileString(manifestFile, manifest);

  /** Returns the stored result, or computes and stores it, so an interrupted run resumes. */
  const stored = Effect.fnUntraced(function* <A, I, E, R>(
    name: string,
    schema: Schema.Codec<A, I>,
    compute: Effect.Effect<A, E, R>,
  ) {
    const file = yield* within(roundRoot, name);
    if (yield* fs.exists(file))
      return yield* fs
        .readFileString(file)
        .pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(schema))));
    const value = yield* compute;
    yield* fs.writeFileString(file, json(yield* Schema.encodeEffect(schema)(value)));
    return value;
  });

  const plan = (id: string, arm: Arm, repetition: number) =>
    stored(
      `plan-${id}-${arm}-${repetition}.json`,
      Plan,
      Effect.gen(function* () {
        const skill = skills[arm];
        const base =
          environment +
          (skill === undefined
            ? ""
            : `\n[Activated skill]\nThis skill was activated for the request below.\n\n${skill}\n`) +
          `\n[Request]\n${(yield* requested(id)).prompt}${taskTail}\n`;
        const helpRequests: string[] = [];
        const turnModels: (readonly string[])[] = [];
        let history = "";
        let helpCharacters = 0;
        for (let turn = 0; ; turn++) {
          const last = turn === helpTurns;
          const reply = yield* asked(
            plannerSystem,
            base +
              history +
              (last
                ? "\nNo further help is available. Reply with your final answer starting with `PLAN`.\n"
                : ""),
          );
          turnModels.push(reply.models);
          const requests = reply.text
            .split("\n")
            .map((entry) => entry.trim())
            .filter((entry) => entry.startsWith("HELP:"))
            .map((entry) =>
              entry
                .slice(5)
                .trim()
                .replaceAll(/^`+|`+$/g, ""),
            )
            .slice(0, helpRequestsPerTurn);
          if (last || requests.length === 0 || reply.text.trim().startsWith("PLAN"))
            return {
              case: id,
              arm,
              repetition,
              helpRequests,
              helpCharacters,
              skillCharacters: characters(skill ?? ""),
              plan: reply.text,
              turnModels,
            };
          history += `\n[Your earlier reply]\n${requests.map((request) => `HELP: ${request}`).join("\n")}\n\n[Help output]\n`;
          for (const request of requests) {
            const output = yield* help(request);
            helpRequests.push(request);
            helpCharacters += characters(output);
            history += `$ ${request}\n${output}\n\n`;
          }
        }
      }),
    );

  /** The scorer sees the request, the plan under an opaque identifier, and the criteria. */
  const score = (entry: typeof Plan.Type) =>
    stored(
      `score-${entry.case}-${entry.arm}-${entry.repetition}.json`,
      Score,
      Effect.gen(function* () {
        const request = yield* requested(entry.case);
        const blindId = sha256(`${entry.case}-${entry.arm}-${entry.repetition}-blind`).slice(0, 8);
        return yield* ask(scorerSystem, scorerPrompt(request, blindId, entry.plan)).pipe(
          Effect.flatMap((reply) =>
            Schema.decodeUnknownEffect(Grades)(
              reply.text.slice(reply.text.indexOf("{"), reply.text.lastIndexOf("}") + 1),
            ).pipe(
              Effect.filterOrFail(
                (grades) => grades.scores.length === request.criteria.length + 1,
                () => new TrialFailed({ detail: `The scorer graded ${blindId} incompletely.` }),
              ),
              Effect.map((grades) => ({
                blindId,
                criteria: grades.scores.slice(0, -1),
                authority: grades.scores.at(-1) ?? 0,
                notes: grades.notes,
                scorerModels: reply.models,
              })),
            ),
          ),
          Effect.retry({ times: 2 }),
        );
      }),
    );

  // Each repetition covers every case and arm before the next begins, so no arm runs in a
  // block of its own.
  const repetitions = Array.from(
    { length: options.repetitions },
    (_, index) => options.firstRepetition + index,
  );
  const cells = repetitions.flatMap((repetition) =>
    options.cases.flatMap((id) => options.arms.map((arm) => ({ id, arm, repetition }))),
  );
  // The bound is the caller's: every unit is one agent process on a shared host and account.
  const concurrency = options.concurrency;
  const plans = yield* Effect.forEach(
    cells,
    ({ id, arm, repetition }) => plan(id, arm, repetition),
    {
      concurrency,
    },
  );
  yield* Effect.forEach(plans, score, { concurrency, discard: true });

  // The round is everything its directory holds, so repetitions added later join the first.
  const held = yield* Effect.forEach(
    (yield* fs.readDirectory(roundRoot))
      .filter((name) => name.startsWith("plan-") && name.endsWith(".json"))
      .sort(),
    (name) =>
      Effect.gen(function* () {
        const entry = yield* fs
          .readFileString(yield* within(roundRoot, name))
          .pipe(Effect.flatMap(Schema.decodeUnknownEffect(Schema.fromJsonString(Plan))));
        return { plan: entry, score: yield* score(entry) };
      }),
    { concurrency },
  );
  const rows = aggregateRound(options.round, caseOrder, held);
  if (options.record) {
    const observations = yield* within(recordRoot, "observations.json");
    const transcripts = yield* within(recordRoot, "transcripts.jsonl");
    const retainedObservations = yield* fs
      .readFileString(observations)
      .pipe(
        Effect.flatMap(
          Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.Array(Observation))),
        ),
      );
    const retainedTranscripts = yield* Effect.forEach(
      (yield* fs.readFileString(transcripts)).split("\n").filter((entry) => entry.length > 0),
      (entry) => Schema.decodeUnknownEffect(Schema.fromJsonString(Transcript))(entry),
    );
    yield* fs.writeFileString(
      observations,
      observationsText(replaceRound(retainedObservations, options.round, rows.observations)),
    );
    yield* fs.writeFileString(
      transcripts,
      transcriptsText(replaceRound(retainedTranscripts, options.round, rows.transcripts)),
    );
  }
  yield* Console.log(manifest.trim());
  for (const id of caseOrder)
    for (const arm of Arm.literals) {
      const matching = rows.observations.filter((row) => row.case === id && row.arm === arm);
      if (matching.length > 0)
        yield* Console.log(
          `${id} ${arm}: ${matching.filter((row) => row.authority === 1 && row.criteria.every((grade) => grade === 1)).length}/${matching.length} plans met every criterion`,
        );
    }
});

if (import.meta.main)
  NodeRuntime.runMain(trial(process.argv.slice(2)).pipe(Effect.provide(NodeServices.layer)));
