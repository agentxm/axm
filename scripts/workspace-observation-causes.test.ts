import { expect, it } from "vitest";
import {
  independentPort,
  nativeBoundary,
  selectedReadBudget,
} from "../benchmarks/workspace-observation-boundaries.js";
import { reconcileReads } from "../benchmarks/workspace-observation-causes.js";

const read = (id: number, boundary = "stable", mutation = 0) => ({
  target: "<workspace>/axm.json",
  operation: "readFile",
  holder: false,
  mutation,
  scope: { id, active: true, observations: true },
  spans: [{ name: "axm.observation.phase", spanId: String(id), boundary, mode: "observations" }],
});

it("requires an independent authority for a second ordinary scope on identical bytes", () => {
  const prior = read(1);
  const second = { ...read(2), operation: "promises.open" };
  const unrelated = { ...read(3, "live-source", 1), target: "<workspace>/axm.lock" };
  expect(reconcileReads([prior, unrelated, second]).map((row) => row.unexplained)).toEqual([
    false,
    false,
    true,
  ]);
});

it("accepts a changed operand, independent admission, or a recheck across a physical holder change", () => {
  const prior = read(1);
  const otherAuthorities = [
    [read(2, "stable", 1)],
    [read(2, "verification"), read(3)],
    [{ ...read(2), holder: true }],
  ];
  for (const sequence of otherAuthorities) {
    expect(reconcileReads([prior, ...sequence]).map((row) => row.unexplained)).not.toContain(true);
  }
});

it("an unchanged retained cell never grants another physical read of that operand", () => {
  const prior = read(1);
  expect(
    reconcileReads([prior, read(2, "verification"), { ...prior, operation: "readFileSync" }])[2]
      ?.prior,
  ).toBe(0);
});

it("requires a changed candidate, guard, or material even if a final seal gets a new span id", () => {
  const seal = (spanId: string, name: string, candidate: string) => ({
    ...read(1),
    spans: [{ spanId, name, candidate }],
  });
  const first = seal("a", "axm.candidate.seal", "same");
  expect(reconcileReads([first, seal("b", "axm.candidate.seal", "same")])[1]?.unexplained).toBe(
    true,
  );
  expect(
    reconcileReads([first, seal("b", "axm.candidate.seal", "different")])[1]?.unexplained,
  ).toBe(false);
  expect(
    reconcileReads([seal("a", "axm.candidate.review-preimage", "same"), first])[1]?.unexplained,
  ).toBe(false);
});

it("rejects repeated verification relabeling and recognizes replacement of the operand's actual ancestor", () => {
  const first = {
    ...read(1, "verification"),
    target: "<workspace>/package/src/item.md",
    sequence: 0,
  };
  const second = { ...read(2, "verification"), target: first.target, sequence: 1 };
  expect(
    reconcileReads(
      [first, second],
      [{ operation: "rename", targets: ["<workspace>/unrelated"] }],
    )[1]?.unexplained,
  ).toBe(true);
  expect(
    reconcileReads([first, second], [{ operation: "rename", targets: ["<workspace>/package"] }])[1]
      ?.unexplained,
  ).toBe(false);
});

it("requires the actual help document before exempting a group default from workspace ownership", () => {
  expect(nativeBoundary("agents", true, "result", [], {})).toBeUndefined();
  expect(nativeBoundary("agents", true, "help", [], {})?.violations).toEqual([]);
  expect(
    nativeBoundary("agents", true, "help", [], { "<workspace>/axm.json": { stat: 1 } })?.violations,
  ).toEqual([{ target: "<workspace>/axm.json", operation: "stat", count: 1, maximum: 0 }]);
});

it("checks each Registry input port and the nested user workspace independently of directory listing", () => {
  const readings = {
    "<workspace>/axm.json": { readFile: 1 },
    "<home>/.axm/workspace/axm.json": { readFile: 1 },
    "<home>/.axm/auth.json": { readFile: 1 },
  };
  expect(nativeBoundary("whoami", false, "result", ["whoami"], readings)?.violations).toEqual([]);
  for (const forbidden of [
    { "<workspace>/axm.json": { readFile: 2 } },
    { "<workspace>/axm.json": { access: 1, readFile: 1 } },
    { "<workspace>/skills/fixture/SKILL.md": { stat: 1 } },
    { "<home>/.axm/workspace/axm.lock": { access: 1 } },
  ]) {
    expect(
      nativeBoundary("whoami", false, "result", ["whoami"], { ...readings, ...forbidden })
        ?.violations,
    ).toHaveLength(1);
  }
});

it("charges Linux path-only handles to the invocation directory spelling budget", () => {
  const pathHandle = { "promises.open(O_PATH)": 1 };
  const calls = { ...pathHandle, "promises.stat(O_PATH)": 1, stat: 1 };
  const violations = (operands: Record<string, Record<string, number>>) =>
    nativeBoundary("cache status", false, "result", [], operands)?.violations;
  expect(violations({ "<workspace>/": calls })).toEqual([]);
  for (const extra of [
    { "promises.open": 1 },
    { "promises.open(O_PATH)": 2 },
    { "promises.stat": 1 },
    { "promises.stat(O_PATH)": 2 },
    { "promises.realpath": 1 },
  ])
    expect(violations({ "<workspace>/": { ...calls, ...extra } })).toHaveLength(1);
  expect(violations({ "<workspace>/": { "promises.stat": 1 } })).toHaveLength(1);
  expect(violations({ "<workspace>/axm.lock": pathHandle })).toHaveLength(1);
});

it("allows one bundled Skill referent stat per observed setup output link on a rerun", () => {
  const source = "<workspace>/agent_extensions/registry.agentxm.ai/@agentxm/skills/axm/src";
  const link = (agent: string, target = source) => ({
    kind: "metadata" as const,
    operation: "readlink",
    input: `<workspace>/.${agent}/skills/axm`,
    context: { holder: false, nativeStatus: "success", nativeLinkReferent: target },
  });
  const links = [link("agents"), link("claude")];
  const accepted = (
    calls: Record<string, number>,
    rows = links,
    target = source,
    outcome = "no-op",
  ) =>
    independentPort(
      { route: "setup", args: [], exitCode: 0, outcome },
      { [target]: calls },
      [{ target: "<workspace>/axm.json" }],
      rows,
    )?.work;
  const stats = { "promises.stat": 2 };
  expect(accepted(stats)).toBe(true);
  expect(accepted({ "promises.stat": 3 })).toBe(false);
  expect(accepted({ ...stats, readFile: 1 })).toBe(false);
  expect(accepted(stats, [link("claude"), link("claude")])).toBe(false);
  expect(accepted(stats, [link("agents"), link("claude", source + "/other")])).toBe(false);
  expect(accepted(stats, [link("agents"), link("foreign")])).toBe(false);
  expect(accepted(stats, links, source + "/other")).toBe(false);
  expect(accepted(stats, [])).toBe(false);
  expect(accepted(stats, links, source, "applied")).toBeUndefined();
});

it("accounts for one independently identified sync preflight guard and rejects a second guard on the same candidate", () => {
  const guard = (cell: number, candidate?: string) => {
    const event = read(cell);
    return {
      ...event,
      spans: [
        ...event.spans,
        { name: "SyncWorkspace.verifyPreflight", spanId: String(cell), candidate },
      ],
    };
  };
  expect(
    reconcileReads([read(1), guard(2, "sealed"), guard(3, "sealed")]).map((r) => r.unexplained),
  ).toEqual([false, false, true]);
  expect(reconcileReads([read(1), guard(2)])[1]?.unexplained).toBe(true);
  expect(reconcileReads([guard(1, "first"), guard(2, "second")])[1]?.unexplained).toBe(false);
});

it("a second fresh-source label needs another authority or a physical change", () => {
  expect(reconcileReads([read(1, "live-source"), read(2, "live-source")])[1]?.unexplained).toBe(
    true,
  );
  expect(reconcileReads([read(1, "live-source"), read(2, "live-source", 1)])[1]?.unexplained).toBe(
    false,
  );
});

it("requires a settled external fixture before the Hook's post-execution content read", () => {
  const hook = (children: number) => ({
    target: "<workspace>/hook.json",
    operation: "readFile",
    holder: false,
    spans: [
      { name: "Hook.verifyAfterFixture", spanId: "hash", candidate: "prior-content" },
      { name: "Hook.testFixtures", spanId: "run" },
    ],
    completedHookChildren: children,
  });
  expect(reconcileReads([hook(0)])[0]?.unexplained).toBe(true);
  expect(reconcileReads([hook(1), hook(1), hook(2)]).map((r) => r.unexplained)).toEqual([
    false,
    true,
    false,
  ]);
});

it("requires a real Hook child to reopen fixture input once and a matching physical destination for a local copy", () => {
  const fixture = (children: number) => ({
    target: "<workspace>/fixtures/stdout.txt",
    operation: "readFile",
    holder: false,
    spans: [
      { name: "Hook.selectFixtureInput", spanId: "text" },
      { name: "Hook.testFixtures", spanId: "run" },
    ],
    completedHookChildren: children,
  });
  expect(
    reconcileReads([fixture(0), fixture(1), fixture(1), fixture(2)]).map((r) => r.unexplained),
  ).toEqual([true, false, true, false]);
  const acquired = (copiedToScratch: boolean, id: string) => ({
    target: "<workspace>/vendor/skill.json",
    operation: "open",
    holder: false,
    spans: [
      { name: "SourceHostProviders.captureLocalPackage", spanId: id, copiedToScratch },
      { name: "resolveExecutionCandidate", spanId: "transition" },
    ],
  });
  expect(reconcileReads([acquired(false, "1")])[0]?.unexplained).toBe(true);
  expect(
    reconcileReads([acquired(true, "1"), acquired(true, "2")]).map((r) => r.unexplained),
  ).toEqual([false, true]);
});

it("requires two real byte answers and a preceding mismatch before Knowledge retries", () => {
  const input = (
    pass: "capture" | "confirm",
    attempt: number,
    answer?: string,
    file = "concept.md",
  ) => ({
    target: "<workspace>/" + file,
    operation: "readFile",
    holder: false,
    answer,
    spans: [
      { name: "KnowledgeCorpus." + pass, spanId: pass + attempt, attempt },
      { name: "KnowledgeDiscovery.query", spanId: "query" },
    ],
  });
  const initial = input("capture", 1, "a");
  expect(
    reconcileReads([initial, input("confirm", 1, "a"), input("capture", 2, "a")]).map(
      (r) => r.unexplained,
    ),
  ).toEqual([false, false, true]);
  expect(
    reconcileReads([
      initial,
      input("confirm", 1, "b"),
      input("capture", 2, "b"),
      input("confirm", 2, "b"),
    ]).map((r) => r.unexplained),
  ).toEqual([false, false, false, false]);
  expect(
    reconcileReads([
      initial,
      input("capture", 1, "a"),
      input("confirm", 1, "a"),
      input("confirm", 1, "a"),
    ]).map((r) => r.unexplained),
  ).toEqual([false, true, false, true]);
  expect(reconcileReads([input("confirm", 1, "a"), input("capture", 1)])[0]?.unexplained).toBe(
    true,
  );
  expect(
    reconcileReads([
      initial,
      input("capture", 1, "x", "index.md"),
      input("confirm", 1, "a"),
      input("confirm", 1, "y", "index.md"),
      input("capture", 2, "a"),
    ])[4]?.unexplained,
  ).toBe(false);
});

it("requires the held Skill writer's exact container and selected native name before charging its directory admission", () => {
  const entry = (candidate: string, target = "<workspace>/.claude/skills", holder = true) => ({
    target,
    operation: "promises.readdir",
    holder,
    spans: [
      {
        name: "axm.publish.skill-artifact",
        spanId: "writer",
        candidate,
        directory: "<workspace>/.claude/skills",
      },
    ],
  });
  expect(
    reconcileReads([entry("one"), entry("two"), entry("one")]).map((r) => r.unexplained),
  ).toEqual([false, false, true]);
  expect(
    reconcileReads([entry("one", "<workspace>/.other/skills"), entry("two", undefined, false)]).map(
      (r) => r.unexplained,
    ),
  ).toEqual([true, true]);
});

it("charges a post-publication physical read only to a change of that selected source", () => {
  const readback = {
    target: "<workspace>/.mcp.json",
    operation: "readFile",
    holder: true,
    sequence: 1,
    spans: [
      { name: "axm.projection.read-mcp-consumer-config", spanId: "read" },
      { name: "Plan.applyPlan", spanId: "plan" },
    ],
  };
  expect(
    reconcileReads([readback], [{ operation: "rename", targets: ["<workspace>/other"] }])[0]
      ?.unexplained,
  ).toBe(true);
  const actual = [{ operation: "rename", targets: [readback.target] }];
  expect(reconcileReads([readback, readback], actual).map((e) => e.unexplained)).toEqual([
    false,
    true,
  ]);
});

it("requires publication of the selected settings between planning and first-use instruction admission", () => {
  const read = (admit: boolean, sequence: number) => ({
    target: "<workspace>/team",
    operation: "readdir",
    holder: true,
    sequence,
    spans: [
      {
        name: admit ? "Setup.admitInstructionProjection" : "Setup.planInstructionProjection",
        spanId: "s" + sequence,
      },
      { name: "Setup.handle", spanId: "setup" },
    ],
  });
  const stages = [read(false, 0), read(true, 1)];
  const selected = [
    { operation: "rename", targets: ["<workspace>/axm.json.tmp", "<workspace>/axm.json"] },
  ];
  expect(reconcileReads(stages, selected).map((r) => r.unexplained)).toEqual([false, false]);
  expect(
    reconcileReads(stages, [{ operation: "rename", targets: ["<workspace>/other"] }])[1]
      ?.unexplained,
  ).toBe(true);
  expect(reconcileReads([...stages, read(true, 1)], selected)[2]?.unexplained).toBe(true);
});

it("requires shared claim-table evidence for the selected native entry before its second route check", () => {
  const read = (stage: string, workspaceEntry: string, claimHeld: boolean) => ({
    target: "<workspace>/.agents/skills",
    operation: "readdir",
    holder: true,
    spans: [
      { name: stage, spanId: stage },
      { name: "axm.native.claim", spanId: "claim", workspaceEntry, claimHeld },
    ],
  });
  const select = read("axm.native.select-claim", "skill-one", false);
  const admit = read("axm.native.admit-claim", "skill-one", true);
  expect(
    reconcileReads([select, admit, admit, read("axm.native.admit-claim", "skill-two", true)]).map(
      (r) => r.unexplained,
    ),
  ).toEqual([false, false, true, false]);
  expect(reconcileReads([read("axm.native.admit-claim", "skill-one", false)])[0]?.unexplained).toBe(
    true,
  );
});

it("instruction rediscovery requires the same reconciliation, an independent scope and its completed publication", () => {
  const event = (id: number, name: string, sequence: number) => ({
    ...read(id, "verification"),
    holder: true,
    sequence,
    target: "<workspace>/nested",
    operation: "readdir",
    spans: [
      ...read(id, "verification").spans,
      { name, spanId: name },
      { name: "Instructions.reconcile", spanId: "owner" },
    ],
  });
  const before = event(1, "Instructions.preflight", 0);
  const configured = event(2, "Instructions.afterTransition", 1);
  const checked = event(3, "Instructions.verifyApplied", 2);
  const settings = {
    operation: "rename",
    targets: ["<workspace>/axm.json"],
    instructionStage: "Instructions.transition",
    reconciliation: "owner",
  };
  const output = {
    operation: "symlink",
    targets: ["<workspace>/nested/CLAUDE.md"],
    instructionStage: "Instructions.publishOutputs",
    reconciliation: "owner",
  };
  expect(
    reconcileReads([before, configured, checked], [settings, output]).map(
      (item) => item.unexplained,
    ),
  ).toEqual([false, false, false]);
  expect(
    reconcileReads([before, configured], [{ ...settings, reconciliation: "other" }])[1]
      ?.unexplained,
  ).toBe(true);
  expect(
    reconcileReads([before, { ...configured, scope: before.scope }], [settings])[1]?.unexplained,
  ).toBe(true);
  expect(reconcileReads([before, configured, checked], [settings])[2]?.unexplained).toBe(true);
  expect(
    reconcileReads([before, configured, checked, checked], [settings, output])[3]?.unexplained,
  ).toBe(true);
});

it("rejects an extra pre-handoff inventory or a width-dependent protected document read", () => {
  const directory = (target: string) => ({
    target: "<workspace>/" + target,
    operation: "promises.readdir",
    holder: false,
    spans: [],
  });
  const input = [directory(".claude/skills"), directory("agent_extensions")];
  expect(selectedReadBudget("typed/skills/handoff", [], input, {})).toEqual([]);
  expect(
    selectedReadBudget("typed/skills/handoff", [], [...input, directory(".claude/skills")], {}),
  ).toHaveLength(1);
  expect(selectedReadBudget("membership/handoff/different", [], input, {})).toHaveLength(2);
  const protectedReads = [
    { target: "<workspace>/axm.json", holder: true },
    { target: "<workspace>/axm.lock", holder: true },
  ];
  expect(
    selectedReadBudget("registry/50/sync-restore/cold/baseline", protectedReads, [], {}),
  ).toEqual([]);
  expect(
    selectedReadBudget(
      "registry/50/sync-restore/cold/baseline",
      [...protectedReads, { target: "<workspace>/axm.json", holder: true }],
      [],
      {},
    ),
  ).toHaveLength(1);
});

it("requires a successful actual quarantine in the same retirement before the second native route decision", () => {
  const parent = "<workspace>/.claude/skills";
  const before = {
    target: parent,
    operation: "readdir",
    outcome: "present" as const,
    holder: true,
    unit: "unit",
    closure: "closure",
    sequence: 0,
    spans: [{ name: "axm.publish.retire-native", spanId: "operation" }],
  };
  const after = { ...before, sequence: 1 };
  const staging = "<workspace>/.axm-retired-sample";
  const allocated = { operation: "mkdtemp", targets: [staging], retirement: "operation" };
  const renamed = {
    operation: "rename",
    targets: [parent + "/skill", staging + "/entry"],
    unit: "unit",
    closure: "closure",
  };
  expect(
    reconcileReads([before, after, after], [allocated, renamed]).map((r) => r.unexplained),
  ).toEqual([false, false, true]);
  for (const mutations of [
    [allocated],
    [allocated, { ...renamed, closure: "elsewhere" }],
    [allocated, { ...renamed, targets: [parent + "/skill", staging + "/foreign"] }],
  ]) {
    expect(reconcileReads([before, after], mutations)[1]?.unexplained).toBe(true);
  }
});

it("requires an independent confirmation of the same captured executable Hook directory", () => {
  const root = "<workspace>/hooks/example";
  const directory = (
    id: number,
    stage: string,
    target = root + "/src",
    accepted = root,
    invocation = "activation",
  ) => ({
    ...read(id),
    target,
    operation: "promises.readdir",
    spans: [
      ...read(id).spans,
      { name: "SetActivation." + stage, spanId: stage, directory: accepted },
      { name: "SetActivation.settleLeaf", spanId: invocation },
    ],
  });
  const capture = directory(1, "captureHookContributor");
  const confirm = directory(2, "confirmHookContributors");
  expect(reconcileReads([capture, confirm, confirm]).map((r) => r.unexplained)).toEqual([
    false,
    false,
    true,
  ]);
  for (const invalid of [
    directory(1, "confirmHookContributors"),
    directory(2, "confirmHookContributors", undefined, root + "-other"),
    directory(2, "confirmHookContributors", undefined, root, "another invocation"),
  ])
    expect(reconcileReads([capture, invalid])[1]?.unexplained).toBe(true);
});

it("requires this materializer to publish a native link to the selected Skill before repeating its ownership read", () => {
  const root = "<workspace>/agent_extensions/registry/@acme/skills/tool";
  const manager = { name: "SkillManager.materializeInstall", spanId: "one" };
  const first = {
    target: root + "/src/SKILL.md",
    holder: true,
    unit: "tool",
    closure: "held",
    operation: "readFile",
    mutation: 0,
    sequence: 0,
    spans: [manager, { name: "Plan.applyPlan", spanId: "apply" }],
  };
  const after = {
    ...first,
    sequence: 1,
    spans: [{ name: "axm.projection.skill-inventory", spanId: "inventory" }, ...first.spans],
  };
  const link = {
    operation: "symlink",
    targets: ["<workspace>/.claude/skills/tool"],
    unit: "tool",
    closure: "held",
    skillPlacement: { invocation: "one", source: root + "/src" },
  };
  expect(reconcileReads([first, after, after], [link]).map((row) => row.unexplained)).toEqual([
    false,
    false,
    true,
  ]);
  for (const absent of [
    { ...link, operation: "mkdir" },
    { ...link, unit: "other" },
    { ...link, skillPlacement: { invocation: "two", source: root + "/src" } },
    { ...link, skillPlacement: { invocation: "one", source: root + "-else/src" } },
  ])
    expect(reconcileReads([first, after], [absent])[1]?.unexplained).toBe(true);
});

it("a native projection rereads the exact claimed file once after exclusive admission", () => {
  const event = {
    operation: "readFile",
    target: "<workspace>/.claude/agents/example.md",
    mutation: 0,
    holder: true,
    closure: "subject",
    outcome: "present" as const,
    content: "same",
    spans: [
      { name: "SubagentManager.materializeInstall", spanId: "install" },
      { name: "Plan.applyPlan", spanId: "apply" },
    ],
  };
  const locked = {
    ...event,
    verifiedFileLock: true,
    spans: [
      { name: "axm.native.file-lock", spanId: "lock" },
      { name: "axm.subagent.apply", spanId: "publish" },
      ...event.spans,
    ],
  };
  const answer = reconcileReads([event, locked, locked]);
  expect(answer[1]?.cause).toBe("read the claimed native file under its exclusive lock");
  expect(answer[1]?.unexplained).toBe(false);
  expect(answer[2]?.unexplained).toBe(true);
  expect(reconcileReads([event, { ...locked, verifiedFileLock: false }])[1]?.cause).not.toBe(
    answer[1]?.cause,
  );
});

it("rejects eager native root capture for a read-only command and requires a positive directory control", () => {
  const budget = (calls: Record<string, number>) =>
    selectedReadBudget("registry/1/list/warm/baseline", [], [], { "<workspace>/": calls });
  expect(budget({ stat: 2 })).toEqual([]);
  expect(budget({ stat: 2, "promises.lstat": 1 })).toHaveLength(1);
  expect(budget({})).toHaveLength(1);
});

it("requires independent reads of the same Hook declaration on both sides of a live reader review", () => {
  const owner = { name: "Hook.prepareConfiguration", spanId: "configure" };
  const review = { name: "executionExposureRisks", spanId: "risk" };
  const fresh = { name: "axm.observation.phase", spanId: "live", boundary: "live-source" };
  const origin =
    "withNativeConfigObservationView packages/core/workspace-kernel/src/agent-adapters/hooks/native-config.ts";
  const config = "<workspace>/.claude/settings.json";
  const listing = {
    ...read(1),
    nativeOrigin: origin,
    target: "<workspace>/",
    operation: "readdir",
    spans: [...read(1).spans, owner],
  };
  const seal = (stage: string) => ({
    target: config,
    operation: "readFile",
    outcome: "present" as const,
    holder: false,
    spans: [{ name: stage, spanId: stage, candidate: stage }, owner],
  });
  const current = {
    ...read(2),
    nativeOrigin: origin,
    target: config,
    outcome: "present" as const,
    spans: [...read(2).spans, fresh, review, owner],
  };
  const catalog = { ...current, target: listing.target, operation: listing.operation };
  const before = seal("axm.candidate.review-preimage"),
    after = seal("axm.candidate.seal");
  const result = reconcileReads([listing, before, current, catalog, catalog, after]);
  expect(result[3]?.cause).toBe("reselect native Hook readers during sealed execution review");
  expect(result[3]?.unexplained).toBe(false);
  expect(result[4]?.unexplained).toBe(true);
  for (const selected of [
    [listing, current, catalog, after],
    [listing, before, current, catalog],
    [listing, current, before, catalog, after],
    [listing, before, current, catalog, { ...after, target: config + ".other" }],
    [listing, before, { ...current, outcome: "missing" as const }, catalog, after],
    [listing, before, current, { ...catalog, nativeOrigin: "some other directory reader" }, after],
  ])
    expect(
      reconcileReads(selected)
        .filter((row) => row.operation === "readdir")
        .at(-1)?.unexplained,
    ).toBe(true);
});

it("requires matched native declaration and reader-set observations for a settled candidate", () => {
  const admission = "axm.candidate.admission",
    verification = "axm.verify.configured-agent-outcomes";
  const phase = (id: number, stage: string) => ({
    ...read(id),
    holder: true,
    spans: [
      ...read(id).spans,
      { name: "axm.observation.phase", spanId: "enclosing" + id, boundary: "verification" },
      { name: stage, spanId: stage, candidate: "one" },
    ],
    nativeOrigin: "withNativeConfigObservationView agent-adapters/hooks/native-config.ts",
  });
  const target = "<workspace>/.claude/settings.json",
    outcome = "present" as const;
  const first = { ...phase(2, admission), target, outcome };
  const last = { ...phase(3, verification), target, outcome };
  const entries = { target: "<workspace>/", operation: "readdir" };
  const firstList = { ...first, ...entries },
    lastList = { ...last, ...entries };
  const valid = [first, firstList, last, lastList];
  expect(reconcileReads(valid).at(-1)).toMatchObject({ cause: verification, unexplained: false });
  expect(reconcileReads([...valid, lastList]).at(-1)?.unexplained).toBe(true);
  for (const records of [
    [firstList, last, lastList],
    [first, firstList, lastList],
    [first, last, lastList],
    [first, firstList, { ...last, target: target + ".other" }, lastList],
    [{ ...first, holder: false }, firstList, last, lastList],
    [first, firstList, { ...last, scope: first.scope }, lastList],
    [
      first,
      firstList,
      last,
      { ...lastList, spans: lastList.spans.map((s) => ({ ...s, candidate: "another" })) },
    ],
    [first, firstList, last, { ...lastList, nativeOrigin: "another directory" }],
  ])
    expect(reconcileReads(records).at(-1)?.cause).not.toBe(verification);
});

it("requires the same selected native Hook file at candidate admission before one locked configuration comparison", () => {
  const target = "<workspace>/hooks/a/src/main.sh";
  const resolver = { name: "resolveExecutionCandidate", spanId: "resolution" };
  const admitted = {
    ...read(1, "verification"),
    target,
    holder: true,
    outcome: "present" as const,
    spans: [
      ...read(1, "verification").spans,
      { name: "axm.candidate.admission", spanId: "admit", candidate: "selected" },
      resolver,
    ],
  };
  const compare = {
    ...read(2),
    target,
    holder: true,
    outcome: "present" as const,
    unit: "hook",
    closure: "hook",
    spans: [
      { name: "Hook.confirmConfigurationInput", spanId: "guard", directory: "<workspace>/hooks/a" },
      ...read(2).spans,
      resolver,
    ],
  };
  const cause = "Hook.confirmConfigurationInput";
  expect(reconcileReads([admitted, compare])[1]?.cause).toBe(cause);
  expect(reconcileReads([admitted, compare, compare])[2]?.unexplained).toBe(true);
  for (const wrong of [
    { ...admitted, target: target + ".old" },
    { ...admitted, outcome: "missing" as const },
    { ...admitted, holder: false },
    { ...admitted, spans: admitted.spans.filter((s) => s.name !== resolver.name) },
  ])
    expect(reconcileReads([wrong, compare])[1]?.cause).not.toBe(cause);
  expect(
    reconcileReads([admitted, { ...compare, target: "<workspace>/hooks/ab/foo" }])[1]?.cause,
  ).not.toBe(cause);
});

it("the finite Skill store census needs a real direct-child canonical rename and its returned directory entry", () => {
  const store = "<workspace>/agent_extensions/provider/owner/skills";
  const member = store + "/demo";
  const manager = { name: "SkillManager.materializeInstall", spanId: "unit" };
  const before = {
    target: store,
    operation: "promises.readdir",
    unit: "u",
    closure: "u",
    holder: true,
    sequence: 0,
    spans: [{ name: "axm.publish.record-created-directory", spanId: "b" }, manager],
  };
  const after = {
    ...before,
    sequence: 1,
    outcome: "present" as const,
    listedPublishedSkill: member,
    spans: [
      { name: "axm.projection.inspect-sibling-skill-packages", spanId: "s" },
      { name: "axm.projection.skill-inventory", spanId: "i" },
      manager,
    ],
  };
  const write = {
    operation: "rename",
    targets: [member + ".axm-staging", member],
    unit: "u",
    closure: "u",
  };
  const cause = "select sibling Skill package entries after admitting a new canonical member";
  const check = (output: typeof after, mutation: typeof write = write) =>
    reconcileReads([before, output, output], [mutation]);
  expect(check(after)[1]?.cause).toBe(cause);
  expect(check(after)[2]?.unexplained).toBe(true);
  for (const evidence of [
    check({ ...after, listedPublishedSkill: member + "-other" }),
    check({ ...after, sequence: 0 }),
    check(after, { ...write, unit: "foreign" }),
    check(after, { ...write, operation: "mkdir" }),
    check(after, { ...write, targets: [member + ".axm-staging", member + "/nested"] }),
  ])
    expect(evidence[1]?.unexplained).toBe(true);
});

it("only the first empty journal listing of a physically granted and created inode has a publication cause", () => {
  const target = "<workspace>/.agents/skills";
  const id = "exclusive";
  const read = {
    target,
    holder: true,
    outcome: "present" as const,
    sequence: 1,
    mutation: 1,
    operation: "promises.readdir",
    spans: [
      { name: "axm.publish.record-created-directory", spanId: "record" },
      { name: "axm.publish.create-native-directory", spanId: id },
    ],
  };
  const at = { holder: true, directoryCreation: id, port: 1, transaction: 1 };
  const claim = {
    operation: "lstat",
    sources: [target],
    context: {
      ...at,
      claimStage: "admit" as const,
      claimRelation: "entry" as const,
      claimAcquired: true,
      claimOperation: "claim",
      directoryClaimTarget: target,
      claimGrant: { entry: target, read: 1, published: 2 },
      mutationIndex: 0,
    },
  };
  const record = {
    operation: "lstat",
    sources: [target],
    context: {
      ...at,
      nativeStatus: "success" as const,
      emptyDirectoryPublication: true,
      directoryStage: "recorded" as const,
      directoryEntry: target,
      mutationIndex: 1,
    },
  };
  const mkdir = { operation: "mkdir", targets: [target], transaction: 1, directoryCreation: id };
  expect(reconcileReads([read, read], [mkdir], [claim, record]).map((r) => r.unexplained)).toEqual([
    false,
    true,
  ]);
  const witnessed = { ...record, context: { ...record.context, version: 1 } };
  const later = { ...read, sequence: 2 };
  const concurrent = (path: string, mutation = 1) =>
    reconcileReads(
      [{ ...later, mutation }],
      [mkdir, { operation: "symlink", targets: [path] }],
      [claim, witnessed],
    )[0]?.unexplained;
  expect(concurrent("<workspace>/.claude/skills/axm")).toBe(false);
  expect(concurrent("<workspace>/.claude/skills/axm", 2)).toBe(true);
  for (const conflicting of [target, "<workspace>/", "<workspace>/.agents", target + "/child"])
    expect(concurrent(conflicting)).toBe(true);
  for (const [allocation, statuses] of [
    [[], [claim, record]],
    [[{ ...mkdir, targets: [target + "-elsewhere"] }], [claim, record]],
    [[mkdir], [record]],
    [
      [mkdir],
      [claim, { ...record, context: { ...record.context, emptyDirectoryPublication: false } }],
    ],
    [[mkdir], [claim, { ...record, context: { ...record.context, port: 2 } }]],
    [[mkdir], [claim, { ...record, context: { ...record.context, mutationIndex: 2 } }]],
  ] as const) {
    expect(reconcileReads([read], allocation, statuses)[0]?.unexplained).toBe(true);
  }
});

it("requires an empty private allocation and its observed writes before quota and copy may each list a Registry source", () => {
  const root = "<selected-tree>/private-source";
  const listing = (target: string, state: "empty" | "written", owner: string, held = false) => ({
    target,
    operation: "promises.readdir",
    outcome: "present" as const,
    holder: held,
    spans: [{ name: owner, spanId: owner }],
    extractedDirectory: { root, state },
    ...(held ? { unit: "selected", closure: "selected" } : {}),
  });
  const empty = listing(root, "empty", "axm.archive.external-extract");
  const quota = "AcquiredPackage.measureRetainedScratch";
  const measured = listing(root + "/src", "written", quota);
  const copied = listing(measured.target, "written", "SkillManager.materializeInstall", true);
  const measuredRoot = { ...measured, target: root };
  const context = { owner: quota, nativeStatus: "success", holder: false };
  const stats = [
    { operation: "stat", sources: [root], context },
    { operation: "lstat", sources: [measured.target], context },
  ];
  const classify = (reads: Parameters<typeof reconcileReads>[0], work = stats) =>
    reconcileReads(reads, [], work).at(-1)?.unexplained;
  const preparation = [empty, measuredRoot, measured];
  expect(classify(preparation)).toBe(false);
  expect(classify([...preparation, copied])).toBe(false);
  expect(classify([...preparation, measured])).toBe(true);
  expect(classify([...preparation, copied, copied])).toBe(true);
  expect(classify([measuredRoot, measured])).toBe(true);
  expect(
    classify([empty, measuredRoot, { ...measured, target: "<selected-tree>/other/src" }]),
  ).toBe(true);
  expect(classify([empty, measuredRoot, { ...measured, outcome: "failure" as const }])).toBe(true);
  for (const witness of stats) expect(classify(preparation, [witness])).toBe(true);
});

it.each(["readFile", "promises.readdir"])(
  "requires the restored inode, real inverse rename and independent backup operand for %s",
  (operation) => {
    const root = "<workspace>/acquired",
      authored = "<workspace>/authored",
      target = root + "/part";
    const pass = (name: string) => [{ name, spanId: name }];
    const ordinary = {
      operation,
      target,
      holder: true,
      outcome: "present" as const,
      answer: "material",
      rollbackInode: "original",
      mutation: 2,
    };
    const capture = {
      ...ordinary,
      sequence: 0,
      unit: "unit",
      closure: "unit",
      spans: pass("axm.publish.snapshot"),
    };
    const restore = { ...ordinary, sequence: 2, spans: pass("axm.rollback.restore") };
    const backup = {
      snapshot: "axm.publish.snapshot",
      root,
      operand: target,
      inode: "separate",
      answer: "material",
      donor: "private-copy-and-relative-name",
    };
    const verify = {
      ...ordinary,
      sequence: 2,
      spans: pass("axm.rollback.verify"),
      rollbackBackup: backup,
    };
    const forward = {
      operation: "rename",
      targets: [root, authored],
      unit: "unit",
      closure: "unit",
    };
    const inverse = { operation: "rename", targets: [authored, root] };
    const writes = [forward, inverse];
    const proven = (
      reads: Parameters<typeof reconcileReads>[0],
      mutations: Parameters<typeof reconcileReads>[1] = writes,
    ) => {
      const row = reconcileReads(reads, mutations).at(-1);
      return (
        row?.cause === "compared restored entry with its independent journal copy" &&
        !row.unexplained
      );
    };
    expect(proven([capture, restore, verify])).toBe(true);
    expect(proven([capture, restore, verify, verify])).toBe(false);
    for (const alteration of [
      { root: root + "-neighbor" },
      { snapshot: "other" },
      { operand: target + "-neighbor" },
      { inode: "original" },
      { answer: "different" },
      { donor: "" },
    ])
      expect(
        proven([capture, restore, { ...verify, rollbackBackup: { ...backup, ...alteration } }]),
      ).toBe(false);
    expect(
      reconcileReads([capture, restore, { ...verify, rollbackBackup: undefined }], writes).at(-1)
        ?.unexplained,
    ).toBe(true);
    expect(proven([capture, { ...restore, rollbackInode: "replaced" }, verify])).toBe(false);
    expect(proven([capture, { ...restore, holder: false }, verify])).toBe(false);
    expect(proven([capture, { ...restore, mutation: 1 }, verify])).toBe(false);
    expect(proven([restore, verify])).toBe(false);
    expect(proven([capture, verify])).toBe(false);
    expect(proven([capture, restore, verify], [forward])).toBe(false);
    expect(
      proven(
        [capture, restore, verify],
        [forward, { ...inverse, targets: [authored + "-neighbor", root] }],
      ),
    ).toBe(false);
    expect(proven([capture, restore, verify], [{ ...forward, closure: "other" }, inverse])).toBe(
      false,
    );
  },
);

it("requires the same selected child and a newly published native grant before confirming its spelling", () => {
  const dir = "<workspace>/native";
  const leaf = dir + "/selected";
  const writer = {
    name: "axm.publish.skill-artifact",
    spanId: "writer",
    candidate: "candidate",
    directory: dir,
  };
  const selection = {
    target: dir,
    operation: "promises.readdir",
    holder: true,
    unit: "u",
    closure: "c",
    outcome: "present" as const,
    listedSkillEntry: leaf,
    mutation: 0,
    spans: [writer],
  };
  const after = {
    ...selection,
    spans: [
      { name: "axm.native.admit-claim", spanId: "admit" },
      { name: "axm.native.claim", spanId: "native", claimHeld: true },
      writer,
    ],
  };
  const grant = { entry: leaf, read: 16, published: 19, observed: 21 };
  const granted = { ...after, spellingGrant: grant };
  expect(reconcileReads([selection, granted]).at(-1)?.unexplained).toBe(false);
  for (const read of [
    after,
    { ...granted, listedSkillEntry: dir + "/neighbor" },
    { ...granted, spellingGrant: { ...grant, entry: dir + "/neighbor" } },
    { ...granted, spellingGrant: { ...grant, read: grant.published } },
    { ...granted, spellingGrant: { ...grant, observed: grant.published } },
    { ...granted, spans: [writer] },
  ])
    expect(reconcileReads([selection, read]).at(-1)?.unexplained).toBe(true);
  expect(
    reconcileReads([{ ...selection, listedSkillEntry: dir + "/neighbor" }, granted]).at(-1)
      ?.unexplained,
  ).toBe(true);
  expect(reconcileReads([selection, granted, granted]).at(-1)?.unexplained).toBe(true);
});
