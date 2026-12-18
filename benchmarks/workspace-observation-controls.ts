import { invocationDirectoryBudget } from "./workspace-observation-boundaries.js";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { fixtureFailure } from "./observability-contract.js";
import type { ObservabilityScenario } from "./observability-fixtures.js";

const port = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      operands: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Int)),
      visits: Schema.Array(Schema.String),
      documentReads: Schema.Array(
        Schema.Struct({
          target: Schema.String,
          outcome: Schema.optionalKey(Schema.Literals(["present", "missing", "failure"])),
          holder: Schema.Boolean,
          scope: Schema.optionalKey(Schema.Struct({ id: Schema.Int, active: Schema.Boolean })),
          spans: Schema.Array(Schema.Struct({ name: Schema.String })),
        }),
      ),
      instructionVisits: Schema.Array(
        Schema.Struct({
          holder: Schema.Boolean,
          fixtureState: Schema.optionalKey(
            Schema.Struct({
              settingsReplaced: Schema.Boolean,
              aliasPresent: Schema.Boolean,
              ignorePresent: Schema.Boolean,
            }),
          ),
        }),
      ),
    }),
  ),
);
const reads = (native: ReturnType<typeof port>, file: string) => {
  const row = native.operands["<workspace>/" + file] ?? {};
  return (row["readFile"] ?? 0) + (row["promises.readFile"] ?? 0) + (row["readFileSync"] ?? 0);
};
const base = (cases: ReadonlyMap<string, ObservabilityScenario>, id: string) => {
  const item = cases.get(id);
  if (!item) throw fixtureFailure("Missing global control fixture " + id);
  return item;
};
const envelope = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      ok: Schema.optionalKey(Schema.Boolean),
      result: Schema.optionalKey(Schema.Unknown),
      mode: Schema.optionalKey(Schema.String),
      outcome: Schema.optionalKey(Schema.String),
      type: Schema.optionalKey(Schema.String),
      usage: Schema.optionalKey(Schema.String),
      code: Schema.optionalKey(Schema.String),
    }),
  ),
);

export const controlScenarios = (
  cases: ReadonlyMap<string, ObservabilityScenario>,
): ReadonlyArray<ObservabilityScenario> => {
  const list = base(cases, "registry/1/list/warm/baseline");
  const help = base(cases, "local/help");
  const lint = base(cases, "local/lint");
  const sync = base(cases, "registry/1/sync-restore/warm/baseline");
  const rows: ObservabilityScenario[] = [];
  const enableSubagent = base(cases, "typed/subagents/enable");
  const nativeSubagent = ".claude/agents/bench-subagents.md";
  const foreignSubagent = "# Maintained outside AXM\n";
  rows.push({
    ...enableSubagent,
    id: "controls/subagent-withdrawn-ownership",
    template: base(cases, "typed/subagents/disable").template,
    expectedExitCode: 6,
    preserveState: true,
    prepare: (fixture, invoke) =>
      Effect.gen(function* () {
        const target = path.join(fixture.workspace, nativeSubagent);
        const lock = path.join(fixture.workspace, "axm.lock");
        if (!fs.existsSync(target) || !fs.readFileSync(lock, "utf8").includes(nativeSubagent))
          return yield* fixtureFailure(
            "The installed Subagent needs its native output and accepted ownership row.",
          );
        yield* invoke(fixture, ["subagents", "disable", "bench-subagents"]);
        if (fs.existsSync(target) || fs.readFileSync(lock, "utf8").includes(nativeSubagent))
          return yield* fixtureFailure(
            "Disabling the Subagent must withdraw the native output and row.",
          );
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, foreignSubagent);
      }),
    verify: ({ fixture, stdout }) =>
      Effect.try(() => {
        if (
          !stdout.includes("AXM has no record of writing this subagent file") ||
          !stdout.includes(nativeSubagent) ||
          fs.readFileSync(path.join(fixture.workspace, nativeSubagent), "utf8") !==
            foreignSubagent ||
          fs.readFileSync(path.join(fixture.workspace, "axm.lock"), "utf8").includes(nativeSubagent)
        )
          throw fixtureFailure(
            "Enable must refuse the unrecorded output and preserve its foreign content and withdrawn ownership.",
          );
        return {
          assertions: [
            "The source CLI withdrew the native file and its row. A foreign replacement then prevented enable and remained byte-for-byte unchanged.",
          ],
        };
      }),
  });
  let inventory: string | undefined;
  let io: string | undefined;
  for (const flag of ["", "--verbose", "-v", "--debug", "--quiet", "-q", "--offline"]) {
    rows.push({
      ...list,
      id: "controls/list-" + (flag.replaceAll("-", "") || "ordinary"),
      args: ["list", ...(flag ? [flag] : [])],
      preserveState: true,
      verify: ({ stdout, artifacts }) =>
        Effect.try(() => {
          const data = envelope(stdout);
          const selected = JSON.stringify(data.result);
          if (
            !data.ok ||
            !selected?.includes("bench-001") ||
            (inventory !== undefined && selected !== inventory)
          )
            throw fixtureFailure("Output policy changed the populated inventory.");
          inventory = selected;
          const native = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
          const work = JSON.stringify(
            Object.entries(native.operands)
              .filter(([name]) => name.startsWith("<workspace>/"))
              .sort(([a], [b]) => a.localeCompare(b)),
          );
          if (
            reads(native, "axm.json") !== 1 ||
            reads(native, "axm.lock") !== 1 ||
            native.visits.length !== 0 ||
            (list.registry?.timeline().length ?? 0) !== 0 ||
            (io !== undefined && work !== io)
          )
            throw fixtureFailure("Inventory work changed across global controls: " + work);
          io = work;
          return {
            assertions: [
              "Identical inventory, physical workspace operands and provider work across output controls. One read of each document, zero instruction walks and zero provider requests.",
            ],
          };
        }),
    });
  }
  const alternate: NonNullable<ObservabilityScenario["prepare"]> = ({ workspace }) =>
    Effect.try(() => {
      const dir = path.join(workspace, "alternate");
      fs.mkdirSync(dir);
      fs.writeFileSync(path.join(dir, "axm.json"), JSON.stringify({ owner: "@acme", agents: [] }));
      fs.writeFileSync(path.join(dir, "axm.lock"), "version = 1\n");
    });
  for (const [id, source, args] of [
    ["directory-long", list, ["--directory", "alternate", "list"]],
    ["directory-short", list, ["-C", "alternate", "list"]],
    ["lint-position", lint, ["lint", "alternate"]],
  ] as const) {
    rows.push({
      ...source,
      id: "controls/" + id,
      args,
      prepare: alternate,
      preserveState: true,
      verify: ({ stdout, artifacts }) =>
        Effect.try(() => {
          const data = envelope(stdout);
          if (!data.ok)
            throw fixtureFailure("The alternative directory must be a valid workspace.");
          if (id === "lint-position")
            Schema.decodeUnknownSync(
              Schema.Struct({
                input: Schema.Struct({ view: Schema.Literal("filesystem") }),
                findings: Schema.Array(Schema.Unknown),
              }),
            )(data.result);
          else if (JSON.stringify(data.result).includes("bench-001"))
            throw fixtureFailure("List leaked the original workspace.");
          const native = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
          if (
            reads(native, "alternate/axm.json") !== 1 ||
            reads(native, "alternate/axm.lock") !== 1 ||
            reads(native, "axm.json") !== 0 ||
            reads(native, "axm.lock") !== 0 ||
            native.visits.length !== 0
          )
            throw fixtureFailure(
              "Workspace selection reread documents or observed the invoking root: " +
                JSON.stringify(native.operands),
            );
          return {
            assertions: [
              "Both selected documents were read once. Neither invoking-workspace document was read and its ordinary subtree was never visited.",
            ],
          };
        }),
    });
  }
  for (const [id, words, exit] of [
    ["topic", ["basic-usage"], 0],
    ["command", ["skills", "install"], 0],
    ["unknown", ["unlisted-axm-topic"], 3],
  ] as const) {
    rows.push({
      ...help,
      id: "controls/help-" + id,
      args: ["help", ...words],
      expectedExitCode: exit,
      preserveState: true,
      verify: ({ stdout }) =>
        Effect.try(() => {
          const data = envelope(stdout);
          if (id === "topic")
            Schema.decodeUnknownSync(
              Schema.Struct({
                topic: Schema.Literal("basic-usage"),
                kind: Schema.Literal("markdown"),
              }),
            )(data.result);
          if (id === "command" && (data.type !== "help" || !data.usage?.includes("skills install")))
            throw fixtureFailure("Help returned a different command.");
          if (id === "unknown" && (data.ok !== false || data.code !== "not_found"))
            throw fixtureFailure("Unknown help topic was accepted.");
          return {
            assertions: [
              "The selected help target determines the reply or not_found exit. The runner enforces zero workspace discovery for help.",
            ],
          };
        }),
    });
  }
  for (const [id, selector, exit] of [
    ["configured", "@acme/skills/bench-001", 0],
    ["absent", "@acme/skills/absent", 3],
    ["invalid", "broken-selector", 9],
  ] as const) {
    rows.push({
      ...sync,
      id: "controls/sync-" + id,
      args: ["sync", selector, "--preview"],
      expectedExitCode: exit,
      preserveState: true,
      verify: ({ stdout, artifacts }) =>
        Effect.try(() => {
          const data = envelope(stdout);
          if (id === "configured") {
            if (
              !data.ok ||
              data.mode !== "preview" ||
              data.outcome !== "previewed" ||
              !JSON.stringify(data.result)?.includes("bench-001")
            )
              throw fixtureFailure("The preview omitted the selected restoration.");
          } else {
            if (data.ok !== false || data.code !== (id === "absent" ? "not_found" : "validation"))
              throw fixtureFailure("Incorrect sync selector diagnostic.");
            const native = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
            if (
              id === "invalid" &&
              Object.keys(native.operands).some(
                (target) => target.startsWith("<workspace>/") && target !== "<workspace>/",
              )
            )
              throw fixtureFailure(
                "A malformed sync selector selected workspace state before its syntax refusal.",
              );
            if (native.visits.length !== 0 || (sync.registry?.timeline().length ?? 0) !== 0)
              throw fixtureFailure(
                "An invalid or absent selector acquired or traversed workspace content.",
              );
          }
          return {
            assertions: [
              "The configured selector previews its missing installation. Absent and malformed selectors have distinct diagnostics and protect workspace state.",
            ],
          };
        }),
    });
  }
  for (const operation of ["install", "update"] as const) {
    const mcp = base(cases, "typed/mcps/" + operation);
    rows.push({
      ...mcp,
      id: "controls/mcp-" + operation + "-workspace",
      verify: ({ stdout, artifacts }) =>
        Effect.try(() => {
          const result = envelope(stdout);
          if (!result.ok || result.outcome !== "applied")
            throw fixtureFailure("The MCP connection did not apply.");
          const actual = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
          const planning = actual.documentReads.filter(
            (row) =>
              !row.holder &&
              row.spans.some(
                (span) =>
                  span.name === "InstallExtensions.plan" ||
                  span.name === "UpdateExtensions.prepare",
              ),
          );
          if (
            !planning.some((row) => row.scope?.active) ||
            planning.some((row) => row.scope?.active === false)
          )
            throw fixtureFailure(
              "Reading the package retired the workspace phase before the MCP placement decision finished.",
            );
          for (const target of ["<workspace>/axm.json", "<workspace>/axm.lock"]) {
            const beforeAdmission = actual.documentReads.filter(
              (event) => !event.holder && event.target === target,
            );
            const bounded = [
              "axm.candidate.review-preimage",
              "executionExposureRisks",
              "axm.candidate.seal",
            ];
            const count = (name: string) =>
              beforeAdmission.filter((event) => event.spans.some((span) => span.name === name))
                .length;
            const initialization = beforeAdmission.filter(
              (event) => event.spans[1]?.name === "Workspace.selectLocation",
            ).length;
            if (
              beforeAdmission.length !== 4 ||
              initialization !== 1 ||
              bounded.some((name) => count(name) !== 1)
            )
              throw fixtureFailure(
                "Unexpected MCP preparation work on " +
                  target +
                  ": " +
                  JSON.stringify(beforeAdmission),
              );
          }
          return {
            assertions: [
              "Automatic selection and planning share the initialized documents. Each document is read exactly four times before admission, for initialization, the review preimage, execution exposure and the final seal. Package acquisition leaves the workspace observation active.",
            ],
          };
        }),
    });
  }
  const viewed = base(cases, "registry/1/view/cold/baseline");
  for (const kind of ["skill", "hook"] as const) {
    const fqn = "@acme/" + kind + "s/bench-001";
    const version = kind === "skill" ? "2.0.0" : "1.0.0";
    for (const form of ["document", "field", "explicit"] as const) {
      const field = form === "field";
      rows.push({
        ...viewed,
        id: "controls/view-" + kind + "-" + form,
        preserveState: true,
        args: [
          "view",
          fqn,
          ...(field ? ["version"] : []),
          ...(form === "explicit" ? ["--type", kind, "--registry", "test"] : []),
        ],
        prepare: ({ workspace }) =>
          Effect.try(() => {
            fs.writeFileSync(path.join(workspace, "axm.lock"), "broken = [");
            fs.mkdirSync(path.join(workspace, "skills", "unrelated"), { recursive: true });
          }),
        verify: ({ stdout, artifacts }) =>
          Effect.try(() => {
            const reply = envelope(stdout);
            const hookDocument = kind === "hook" && !field;
            if (!reply.ok)
              throw fixtureFailure(
                "The qualified target must resolve independently of the broken local lock.",
              );
            if (field) {
              if (reply.result !== version)
                throw fixtureFailure("Incorrect selected published version.");
            } else {
              const result = Schema.decodeUnknownSync(
                Schema.Struct({
                  fqn: Schema.String,
                  latest: Schema.Struct({ version: Schema.String }),
                  hook: Schema.optionalKey(
                    Schema.Struct({
                      evidence: Schema.Literal("published-static-only"),
                      agentOutputStatuses: Schema.Array(Schema.Struct({ agentId: Schema.String })),
                    }),
                  ),
                }),
              )(reply.result);
              if (
                result.fqn !== fqn ||
                result.latest.version !== version ||
                (hookDocument
                  ? result.hook?.agentOutputStatuses.map((row) => row.agentId).join(",") !==
                    "claude-code"
                  : result.hook !== undefined)
              )
                throw fixtureFailure(
                  "The published result lost its selected identity, version or configured Hook agents.",
                );
            }
            const actual = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
            const unnecessary = Object.keys(actual.operands).filter(
              (name) =>
                name.startsWith("<workspace>/") &&
                name !== "<workspace>/" &&
                name !== "<workspace>/axm.json",
            );
            const requests = viewed.registry?.timeline() ?? [];
            const selected = requests.filter((request) =>
              request.key.includes('"purpose":"select"'),
            );
            const archives = requests.filter((request) => request.archiveBody);
            const authorized = requests.filter((request) =>
              request.key.includes('"purpose":"authorize-exact"'),
            );
            if (
              actual.visits.length ||
              unnecessary.length ||
              reads(actual, "axm.json") !== 1 ||
              selected.length !== 1 ||
              archives.length !== (hookDocument ? 1 : 0) ||
              authorized.length !== (hookDocument ? 1 : 0) ||
              requests.length !== (hookDocument ? 3 : 1) ||
              requests.some((request) => request.status !== 200)
            )
              throw fixtureFailure(
                "Qualified metadata performed unexpected workspace or provider work: " +
                  JSON.stringify({ operands: actual.operands, requests }),
              );
            return {
              assertions: [
                "The qualified identity works with a corrupt lock. Only the settings needed to select the Registry and configure Hook outcomes are read. A full Hook document acquires its archive once, and selecting a field acquires no archive.",
              ],
            };
          }),
      });
    }
  }
  const setup = base(cases, "local/setup");
  for (const initialized of [false, true]) {
    rows.push({
      ...setup,
      id: "controls/setup-" + (initialized ? "rerun" : "first-install"),
      ...(initialized
        ? ({
            preserveState: true,
            prepare: (fixture, invoke) => Effect.asVoid(invoke(fixture, setup.args)),
          } satisfies Pick<ObservabilityScenario, "prepare" | "preserveState">)
        : {}),
      verify: ({ fixture: { workspace }, stdout, artifacts }) =>
        Effect.try(() => {
          const reply = envelope(stdout);
          const result = Schema.decodeUnknownSync(
            Schema.Struct({
              status: Schema.String,
              defaultSkillInstalled: Schema.Boolean,
              changed: Schema.Boolean,
            }),
          )(reply.result);
          const native = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
          const skill = path.join(workspace, ".claude", "skills", "axm", "SKILL.md");
          if (
            !reply.ok ||
            result.status !== (initialized ? "already-initialized" : "initialized") ||
            result.defaultSkillInstalled !== !initialized ||
            result.changed !== !initialized ||
            !fs.readFileSync(skill, "utf8").includes("name: axm")
          )
            throw fixtureFailure(
              "Setup failed to distinguish first use from a rerun or failed to install the bundled Skill.",
            );
          const walks = initialized ? [] : ["locked", "locked"];
          const settingsReads = reads(native, "axm.json");
          const lockReads = reads(native, "axm.lock");
          const publications = ["<workspace>/axm.json", "<workspace>/axm.lock"].every((target) =>
            native.documentReads.some(
              (r) =>
                r.target === target &&
                r.holder &&
                r.spans.some((s) => s.name === "axm.publish.file"),
            ),
          );
          const documents = initialized
            ? settingsReads === 1 && lockReads === 0
            : publications &&
              native.documentReads.every((r) => r.holder) &&
              settingsReads <= 5 &&
              lockReads <= 4;
          if (JSON.stringify(native.visits) !== JSON.stringify(walks) || !documents)
            throw fixtureFailure(
              "Setup exceeded its selected document and instruction verification budget: " +
                JSON.stringify({ settingsReads, lockReads, publications, walks: native.visits }),
            );
          return {
            assertions: [
              "The first setup selects the bundled Skill and proves its installed bytes. It walks the instruction tree during planning and again after publishing settings. An initialized rerun reads only its settings.",
            ],
          };
        }),
    });
  }
  const guidance = "Portable authored guidance.\n";
  for (const [id, scope, source, exit] of [
    ["disabled", "project", "off", 0],
    ["selected", "project", "TEAM.md", 0],
    ["escape", "project", "../escape", 9],
    ["wrong-scope", "user", "TEAM.md", 2],
  ] as const) {
    rows.push({
      ...setup,
      id: "controls/setup-instructions-" + id,
      args: [
        "init",
        "--scope",
        scope,
        "--agent",
        "claude-code",
        "--instructions",
        source,
        "--preview",
      ],
      expectedExitCode: exit,
      preserveState: true,
      prepare: ({ workspace }) =>
        Effect.try(() => {
          fs.writeFileSync(path.join(workspace, "TEAM.md"), guidance);
        }),
      verify: ({ stdout, artifacts }) =>
        Effect.try(() => {
          const reply = envelope(stdout);
          const actual = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
          if (exit === 0) {
            const result = Schema.decodeUnknownSync(
              Schema.Struct({
                instructions: Schema.Struct({
                  enabled: Schema.Boolean,
                  fileName: Schema.optionalKey(Schema.String),
                }),
              }),
            )(reply.result);
            if (
              !reply.ok ||
              reply.mode !== "preview" ||
              result.instructions.enabled !== (id === "selected") ||
              (id === "selected" && result.instructions.fileName !== source)
            )
              throw fixtureFailure("Setup preview reported the wrong instruction source.");
          } else if (
            reply.ok !== false ||
            reply.code !== (id === "wrong-scope" ? "usage" : "validation")
          )
            throw fixtureFailure("Unsafe or inapplicable instruction selection was accepted.");
          const expectedVisits = id === "selected" ? ["unlocked"] : [];
          const locks = actual.documentReads.filter((r) => r.target === "<workspace>/axm.lock");
          const optionalLock =
            id === "selected" &&
            locks.length === 1 &&
            locks[0]?.outcome === "missing" &&
            locks[0].spans.some((s) => s.name === "workspace.read-model.state.lockfile.raw");
          const descendants = Object.keys(actual.operands).filter(
            (name) => name.startsWith("<workspace>/") && name !== "<workspace>/",
          );
          const rootCalls = actual.operands["<workspace>/"] ?? {};
          const rootBudget = invocationDirectoryBudget(rootCalls, 1);
          if (
            JSON.stringify(actual.visits) !== JSON.stringify(expectedVisits) ||
            reads(actual, "axm.json") ||
            (!optionalLock && reads(actual, "axm.lock")) ||
            (id !== "selected" && reads(actual, "TEAM.md")) ||
            (id === "escape" &&
              (descendants.some((target) => target !== "<workspace>/axm.json") ||
                Object.keys(actual.operands).some((target) =>
                  target.startsWith("<home>/.axm/workspace"),
                ))) ||
            (id === "wrong-scope" &&
              (descendants.length ||
                Object.entries(rootCalls).some(
                  ([method, count]) => count > (rootBudget[method] ?? 0),
                )))
          )
            throw fixtureFailure(
              "Setup accessed state outside its first-use instruction decision.",
            );
          return {
            assertions: [
              "The first-use preview writes nothing. It reports the selected instruction source or precise refusal. Disabled and refused selections read zero authored source bytes.",
            ],
          };
        }),
    });
  }
  for (const [id, behavior, file, exit] of [
    ["ignored", "--gitignore", "TEAM.md", 0],
    ["retained", "--no-gitignore", "TEAM.md", 0],
    ["escape", "--gitignore", "../escape", 10],
  ] as const) {
    rows.push({
      ...setup,
      command: "instructions enable",
      id: "controls/instruction-file-" + id,
      args: ["instructions", "enable", "--file", file, behavior],
      expectedExitCode: exit,
      environment: { ...setup.environment, AXM_WORKSPACE_PROBE_INSTRUCTION_TRANSITION: "1" },
      prepare: ({ workspace }) =>
        Effect.try(() => {
          fs.writeFileSync(
            path.join(workspace, "axm.json"),
            JSON.stringify({ owner: "@acme", agents: ["claude-code"], instructionFiles: false }),
          );
          fs.writeFileSync(path.join(workspace, "axm.lock"), "version = 1\n");
          fs.mkdirSync(path.join(workspace, ".git"), { recursive: true });
          fs.writeFileSync(path.join(workspace, "TEAM.md"), guidance);
        }),
      verify: ({ fixture: { workspace }, stdout, artifacts }) =>
        Effect.try(() => {
          const reply = envelope(stdout);
          const actual = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
          const settings = JSON.parse(fs.readFileSync(path.join(workspace, "axm.json"), "utf8"));
          const ignore = path.join(workspace, ".gitignore");
          const entries = fs.existsSync(ignore) ? fs.readFileSync(ignore, "utf8").split("\n") : [];
          const stages = actual.instructionVisits.map((event) => [
            event.holder,
            event.fixtureState?.settingsReplaced,
            event.fixtureState?.aliasPresent,
            event.fixtureState?.ignorePresent,
          ]);
          const before = [false, false, false, false];
          const admitted = [true, false, false, false];
          const expected =
            exit === 0
              ? [before, admitted, [true, true, false, false], [true, true, true, id === "ignored"]]
              : [before, admitted];
          if (
            JSON.stringify(stages) !== JSON.stringify(expected) ||
            fs.readFileSync(path.join(workspace, "TEAM.md"), "utf8") !== guidance
          )
            throw fixtureFailure(
              "Instruction discovery did not follow actual admission, settings publication and alias publication: " +
                JSON.stringify(stages),
            );
          if (exit === 0) {
            if (
              !reply.ok ||
              reply.outcome !== "applied" ||
              settings.instructionFiles?.fileName !== file ||
              settings.instructionFiles.gitignoreAliases !== (id === "ignored") ||
              entries.includes("/CLAUDE.md") !== (id === "ignored") ||
              fs.readFileSync(path.join(workspace, "CLAUDE.md"), "utf8") !== guidance
            )
              throw fixtureFailure(
                "Instruction setup did not persist the selected source, alias content and Git policy.",
              );
          } else if (
            reply.outcome !== "failed" ||
            settings.instructionFiles !== false ||
            fs.existsSync(path.join(workspace, "CLAUDE.md")) ||
            fs.existsSync(path.join(workspace, "..", "escape"))
          )
            throw fixtureFailure("An escaped instruction source altered protected state.");
          return {
            assertions: [
              "Checked the actual alias bytes, settings and ignore entries after selecting an explicit source. Escaping the selected workspace fails without publishing an alias or touching the outside operand.",
            ],
          };
        }),
    });
  }
  for (const [id, command] of [
    ["root", ["publish"]],
    ["typed", ["skills", "publish"]],
  ] as const) {
    const publication = base(cases, "typed/" + command.join("/"));
    for (const selection of ["default", "explicit"]) {
      rows.push({
        ...publication,
        id: "controls/publish-" + id + "-" + selection,
        args: [
          ...command,
          "@acme/skills/bench-authored",
          "--preview",
          ...(selection === "explicit" ? ["--registry", "test"] : []),
        ],
        preserveState: true,
        verify: ({ stdout, artifacts }) =>
          Effect.try(() => {
            const reply = envelope(stdout);
            const result = Schema.decodeUnknownSync(
              Schema.Struct({
                selection: Schema.Struct({
                  registry: Schema.Literal("test"),
                  decisions: Schema.Array(
                    Schema.Struct({ id: Schema.String, disposition: Schema.String }),
                  ),
                }),
              }),
            )(reply.result);
            if (
              !reply.ok ||
              reply.mode !== "preview" ||
              reply.outcome !== "previewed" ||
              !result.selection.decisions.some(
                (row) => row.id === "@acme/skills/bench-authored" && row.disposition === "included",
              )
            )
              throw fixtureFailure("Publication did not select the authored version.");
            const actual = port(fs.readFileSync(path.join(artifacts, "filesystem.json"), "utf8"));
            if (
              reads(actual, "axm.json") !== 2 ||
              (reads(actual, "axm.lock") !== 2 && reads(actual, "axm.lock") !== 4) ||
              !["axm.json", "axm.lock"].every((name) =>
                ["Workspace.selectLocation", "axm.candidate.seal"].every(
                  (stage) =>
                    actual.documentReads.filter(
                      (r) =>
                        !r.holder &&
                        r.target === "<workspace>/" + name &&
                        r.spans.some((s) => s.name === stage),
                    ).length === 1,
                ),
              ) ||
              actual.visits.length
            )
              throw fixtureFailure(
                "Publication exceeded workspace selection, candidate reconciliation and sealing: " +
                  JSON.stringify(actual.operands),
              );
            return {
              assertions: [
                "Setup and Registry selection share strict working documents. The two preparation decisions confirm the selected lock against its current version, or read it when the port lacks versions. Sealing independently reads both files. The preview changes neither the workspace nor the Registry.",
              ],
            };
          }),
      });
    }
  }
  return rows;
};
