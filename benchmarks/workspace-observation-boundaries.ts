import type { FirstWorkRow } from "./workspace-observation-first-work.js";
import * as path from "node:path";

const host = new Set([
  "help",
  "schema",
  "agents capabilities",
  "cache status",
  "cache verify",
  "cache prune",
  "diagnostics show",
  "diagnostics export",
  "upgrade",
]);
const registry = new Set([
  "login",
  "logout",
  "whoami",
  "token show",
  "token list",
  "token revoke",
  "archive",
  "unarchive",
  "deprecate",
  "undeprecate",
  "yank",
  "unyank",
  "verify",
  "visibility set",
]);
type Counts = Readonly<Record<string, number>>;

/** Native work for selecting the invocation directory, including Linux handle identity checks. */
export const invocationDirectoryBudget = (calls: Counts, roots: number): Counts => {
  const pathHandles = Math.min(roots, calls["promises.open(O_PATH)"] ?? 0);
  return {
    realpath: roots - pathHandles,
    "promises.realpath": roots - pathHandles,
    "promises.open(O_PATH)": roots,
    "promises.stat(O_PATH)": pathHandles,
    stat: 1,
  };
};

/** Check real workspace operands, including the user workspace nested beneath the host credentials directory. */
export const nativeBoundary = (
  route: string,
  group: boolean,
  document: string | undefined,
  args: readonly string[],
  operands: Readonly<Record<string, Counts>>,
) => {
  const passive = group && (document === "help" || (route === "" && document === "version"));
  const remote = registry.has(route);
  if (!passive && !host.has(route) && !remote) return undefined;
  const workspace = Object.entries(operands).filter(
    ([target]) =>
      target.startsWith("<workspace>/") ||
      target === "<home>/.axm/workspace" ||
      target.startsWith("<home>/.axm/workspace/"),
  );
  const allowed: Record<string, Counts> = {};
  if (!passive && !["help", "schema"].includes(route)) {
    // Application dispatch selects the supplied invocation directory. Registry selection also canonicalizes that directory.
    const roots = remote ? 2 : 1;
    allowed["<workspace>/"] = {
      ...invocationDirectoryBudget(operands["<workspace>/"] ?? {}, roots),
      ...(route === "upgrade" ? { access: 4 } : {}),
    };
  }
  if (remote) {
    for (const settings of ["<workspace>/axm.json", "<home>/.axm/workspace/axm.json"])
      allowed[settings] = { readFile: 1 };
  }
  const resultOption = args.indexOf("--publish-result");
  const explicit =
    route === "verify" && resultOption !== -1
      ? args[resultOption + 1]
      : route === "diagnostics export"
        ? args[3]
        : undefined;
  if (explicit) {
    const relative = explicit.startsWith("<workspace>/")
      ? explicit.slice("<workspace>/".length)
      : explicit;
    const normalized = path.normalize(relative);
    if (!path.isAbsolute(normalized) && normalized !== ".." && !normalized.startsWith("../")) {
      allowed["<workspace>/" + normalized] =
        route === "verify" ? { access: 1, readFile: 1 } : { access: 1, stat: 1 };
    }
  }
  const violations = workspace.flatMap(([target, calls]) =>
    Object.entries(calls)
      .filter(([op, count]) => count > (allowed[target]?.[op] ?? 0))
      .map(([op, count]) => ({
        target,
        operation: op,
        count,
        maximum: allowed[target]?.[op] ?? 0,
      })),
  );
  return {
    authority: passive
      ? "Parser help or version"
      : remote
        ? "Registry selection and credentials"
        : "Host or command parser",
    observed: Object.fromEntries(workspace),
    allowed,
    violations,
  };
};

export const unrelatedSubagentReads = (
  scenario: string,
  operands: Readonly<Record<string, Counts>>,
) => {
  const typed = ["typed/subagents/enable", "typed/subagents/new"].includes(scenario);
  if (!typed && scenario !== "typed/subagents/uninstall") return [];
  const unrelated = new Map(
    typed
      ? [
          ["<workspace>/.qwen/settings.json", "readFile"],
          ["<workspace>/.zencoder/skills", "readdir"],
        ]
      : [],
  );
  unrelated.set("<workspace>/.mimocode/agents", "readdir");
  return Array.from(unrelated).flatMap(([target, primitive]) =>
    Object.entries(operands[target] ?? {})
      .filter(
        ([name, count]) =>
          name.replace(/^promises\./u, "").replace(/Sync$/u, "") === primitive && count > 0,
      )
      .map(([operation, count]) => ({ target, operation, count })),
  );
};

export const packMembershipDirectoryViolations = (
  scenario: string,
  operands: Readonly<Record<string, Counts>>,
) => {
  if (
    ![
      "typed/packs/add",
      "typed/packs/remove",
      "preview/packs-add",
      "preview/packs-remove",
    ].includes(scenario)
  )
    return [];
  return ["<workspace>/packs", "<workspace>/skills"].filter(
    (target) =>
      Object.entries(operands[target] ?? {}).reduce(
        (count, [name, calls]) =>
          count +
          (name.replace(/^promises\./u, "").replace(/Sync$/u, "") === "readdir" ? calls : 0),
        0,
      ) !== 1,
  );
};

/** Budgets for equivalent scopes, plus the independent read after acquiring the transition lock. */
export const selectedReadBudget = (
  scenario: string,
  documents: ReadonlyArray<{
    target: string;
    holder: boolean;
    spans?: readonly { name: string }[];
  }>,
  workspaceReads: ReadonlyArray<{
    target: string;
    operation: string;
    holder: boolean;
    unit?: string | undefined;
    mutation?: number | undefined;
    sequence?: number | undefined;
    spans: readonly { name: string }[];
  }>,
  operands: Readonly<Record<string, Counts>>,
) => {
  const failures: string[] = [];
  if (scenario === "registry/1/list/warm/baseline") {
    const root = Object.entries(operands["<workspace>/"] ?? {});
    const count = (operation: string) =>
      root.reduce(
        (total, [name, calls]) =>
          name.replace(/^promises\./u, "").replace(/Sync$/u, "") === operation
            ? total + calls
            : total,
        0,
      );
    if (count("stat") < 1 || count("lstat") !== 0)
      failures.push(
        "Plain list must select its execution directory without capturing native write roots.",
      );
  }
  if (scenario === "controls/setup-instructions-selected") {
    const choice = workspaceReads.filter(
      (r) =>
        !r.holder &&
        r.target === "<workspace>/TEAM.md" &&
        /(?:readFile|open)(?:Sync)?$/u.test(r.operation),
    );
    if (choice.length !== 1)
      failures.push("Setup must read its selected source once for the option and the alias plan.");
  }
  if (scenario === "local/lint-fix" || scenario === "preview/lint") {
    const lock = documents.filter((r) => !r.holder && r.target === "<workspace>/axm.lock");
    const native = workspaceReads.filter(
      (r) =>
        !r.holder &&
        r.target === "<workspace>/.claude/settings.json" &&
        /readFile(?:Sync)?$/u.test(r.operation),
    );
    const stableRoots = workspaceReads.filter(
      (r) =>
        !r.holder &&
        r.target === "<workspace>/" &&
        /readdir(?:Sync)?$/u.test(r.operation) &&
        r.spans.some((s) => s.name === "axm.observation.phase"),
    );
    // The private link probe precedes the ordinary catalog and can have its
    // own live path admissions. The last root mutation precedes both readers.
    const latest = stableRoots.at(-1);
    const selectedRoots = latest && stableRoots.filter((r) => r.sequence === latest.sequence);
    if (lock.length !== 1 || native.length !== 1 || selectedRoots?.length !== 1)
      failures.push(
        `${scenario} must check the selected lockfile, Claude settings and final root membership once while preparing lint decisions, observed ${lock.length}/${native.length}/${selectedRoots?.length ?? 0}.`,
      );
  }
  if (scenario === "local/agents-add" || scenario === "local/agents-remove") {
    const selected = documents.filter((r) => !r.holder && r.target === "<workspace>/axm.lock");
    const preparation = selected.filter((r) =>
      r.spans?.some(
        (span) =>
          span.name === "DesiredStateReader.evaluate" || span.name === "LockfileReader.state",
      ),
    );
    const seal = selected.filter((r) =>
      r.spans?.some((span) => span.name === "axm.candidate.seal"),
    );
    const initialization = selected.filter((r) =>
      r.spans?.some((s) => s.name === "Workspace.selectLocation"),
    );
    // Removal exposes the membership decision before the caller supplies cleanup.
    // Each decision either confirms the initialized version or reads its own bytes.
    const decisions = scenario === "local/agents-remove" ? 2 : 1;
    if (
      initialization.length !== 1 ||
      seal.length !== 1 ||
      preparation.length > decisions ||
      selected.length !== initialization.length + seal.length + preparation.length
    )
      failures.push(
        scenario +
          " requires one initialized lock, one version confirmation or fallback per decision, and one independent candidate seal.",
      );
  }
  if (scenario === "typed/subagents/enable") {
    for (const suffix of ["/subagent.json", "/src/bench-subagents.md"]) {
      const reads = workspaceReads.filter(
        (r) =>
          r.operation === "readFile" &&
          r.holder &&
          r.target.endsWith(suffix) &&
          r.spans[0]?.name === "SubagentManager.materializeInstall",
      );
      if (reads.length !== 1)
        failures.push(
          `${scenario} must validate and hash the selected ${suffix} from one materialization read, observed ${reads.length}.`,
        );
    }
  }
  if (scenario === "git/exact-restore" || scenario === "git/update") {
    const bodies = workspaceReads.filter(
      (r) =>
        r.holder &&
        r.target.startsWith("<workspace>/agent_extensions/") &&
        r.target.endsWith("/src/SKILL.md") &&
        /readFile(?:Sync)?$/u.test(r.operation) &&
        r.spans.some((s) => s.name === "SkillManager.materializeInstall"),
    );
    const published = bodies.filter((r) =>
      r.spans.some((s) => s.name === "axm.publish.directory-readback"),
    );
    if (
      published.length !== 1 ||
      published.some(
        (read) =>
          read.unit === undefined ||
          read.mutation === undefined ||
          read.sequence === undefined ||
          bodies.filter(
            (r) =>
              r.unit === read.unit &&
              r.target === read.target &&
              r.mutation === read.mutation &&
              r.sequence === read.sequence,
          ).length !== 1,
      )
    )
      failures.push(
        scenario +
          " must use its one native post-publication Skill body for the journal and native identity.",
      );
  }
  if (scenario === "typed/packs/unpack") {
    const admitted = workspaceReads.filter(
      (r) =>
        r.holder &&
        r.target.endsWith("/pack.json") &&
        /readFile(?:Sync)?$/u.test(r.operation) &&
        r.spans.some((s) => s.name === "DesiredStateReader.evaluate") &&
        r.spans.some(
          (s) =>
            s.name === "PackManager.isInstalled" || s.name === "PackManager.materializeUninstall",
        ),
    );
    if (admitted.length !== 1)
      failures.push(
        `Pack withdrawal must select its manifest once for presence and retirement, observed ${admitted.length}.`,
      );
  }
  if (
    ["typed/mcps/adopt", "typed/mcps/import", "preview/mcps-adopt", "preview/mcps-import"].includes(
      scenario,
    )
  ) {
    const selections = workspaceReads.filter(
      (r) =>
        !r.holder &&
        r.target === "<workspace>/.mcp.json" &&
        /readFile(?:Sync)?$/u.test(r.operation),
    );
    if (selections.length !== 1)
      failures.push(
        `${scenario} must discover and seal the selected native MCP input with one read, observed ${selections.length}.`,
      );
  }
  if (scenario === "typed/mcps/adopt") {
    const source = workspaceReads.filter(
      (read) =>
        read.target === "<workspace>/.mcp.json" && /readFile(?:Sync)?$/u.test(read.operation),
    );
    const forUse = (span: string) =>
      source.filter((read) => read.spans.some((s) => s.name === span)).length;
    if (
      forUse("axm.publish.read-locked-mcp-config") !== 1 ||
      forUse("axm.projection.read-mcp-consumer-config") !== 0 ||
      forUse("axm.verify.transaction") !== 1
    )
      failures.push(
        "MCP adoption must read the locked source once, confirm those bytes for its consumer report, and independently verify the final file.",
      );
  }
  if (scenario === "typed/mcps/add") {
    const reads = workspaceReads.filter(
      (r) =>
        r.target === "<workspace>/.mcp.json" &&
        r.operation === "readFile" &&
        r.holder &&
        r.spans[0]?.name === "Plan.applyPlan",
    );
    if (reads.length !== 1)
      failures.push(
        `${scenario} must select and validate the pre-lock MCP config from one read, observed ${reads.length}.`,
      );
  }
  if (
    [
      "typed/skills/handoff",
      "preview/skills-handoff",
      "membership/handoff/implicit",
      "membership/handoff/matching",
      "membership/handoff/different",
    ].includes(scenario)
  ) {
    const expected = scenario.endsWith("/different") ? 0 : 1;
    for (const target of ["<workspace>/.claude/skills", "<workspace>/agent_extensions"]) {
      const actual = workspaceReads.filter(
        (r) => r.target === target && !r.holder && /readdir(?:sync)?$/iu.test(r.operation),
      ).length;
      if (actual !== expected)
        failures.push(
          `${scenario} must list ${target} ${expected} times during preparation, observed ${actual}.`,
        );
    }
  }
  if (/^registry\/(?:1|10|50)\/sync-restore\/(?:warm|cold)\/baseline$/u.test(scenario)) {
    for (const target of ["<workspace>/axm.json", "<workspace>/axm.lock"]) {
      const reads = documents.filter((item) => item.target === target);
      const held = reads.filter((item) => item.holder).length;
      if (held !== 1 || reads.length - held > 4)
        failures.push(
          `${scenario} requires one independent document read under the holder and at most four before it for ${target}, observed ${held}/${reads.length - held}.`,
        );
    }
    const user = documents.filter((item) => item.target === "<home>/.axm/workspace/axm.json");
    if (user.filter((item) => !item.holder).length > 1 || user.some((item) => item.holder))
      failures.push(scenario + " repeatedly attempted to read the absent user settings payload.");
  }
  return failures;
};

// This fixture restores distinct Skill names into exactly two populated agent containers. Each
// write is admitted separately, while discovery may obtain the names before and after the first write.
export const restoredSkillDirectories = (
  scenario: string,
  operands: Readonly<Record<string, Counts>>,
  reads: ReadonlyArray<{
    target: string;
    operation: string;
    holder: boolean;
    spans: readonly {
      name: string;
      directory?: string | undefined;
      candidate?: string | undefined;
    }[];
  }>,
) => {
  if (scenario !== "registry/50/sync-restore/cold/baseline") return [];
  const violations: string[] = [];
  const count = (calls: Counts, operation: string) =>
    Object.entries(calls).reduce(
      (sum, [name, n]) =>
        sum + (name.replace(/^promises\./u, "").replace(/Sync$/u, "") === operation ? n : 0),
      0,
    );
  const skills = Object.entries(operands).filter(([target]) =>
    /^<workspace>\/agent_extensions\/[^/]+\/@acme\/skills\/bench-\d{3}\/src\/SKILL\.md$/u.test(
      target,
    ),
  );
  if (
    skills.length !== 50 ||
    skills.some(([, calls]) => count(calls, "readFile") === 0 || count(calls, "access") > 1)
  )
    violations.push(
      "Each restored Skill must read its canonical file and may check its existence once.",
    );
  for (const [folder, populated] of [
    [".adal", false],
    [".claude", true],
    [".agents", true],
  ] as const) {
    const target = "<workspace>/" + folder + "/skills";
    const relevant = reads.filter(
      (r) =>
        r.target === target &&
        r.operation.toLowerCase().endsWith("readdir") &&
        r.spans.some((s) => s.name === "SkillManager.materializeInstall"),
    );
    const writers = relevant.flatMap((r) =>
      r.holder
        ? r.spans.filter(
            (s) =>
              s.name === "axm.publish.skill-artifact" &&
              s.directory === target &&
              s.candidate !== undefined,
          )
        : [],
    );
    const inventory = relevant.filter((r) =>
      r.spans.some((s) => s.name === "axm.projection.skill-inventory"),
    );
    const width = populated ? 50 : 0;
    if (writers.length !== width || new Set(writers.map((s) => s.candidate)).size !== width)
      violations.push(
        target + " did not admit exactly one directory observation per selected Skill.",
      );
    if (
      inventory.length > (populated ? 2 : 0) ||
      relevant.length !== inventory.length + writers.length
    )
      violations.push(target + " required extra materializer directory discovery.");
    for (const op of ["access", "stat"]) {
      if (count(operands[target] ?? {}, op) > width)
        violations.push(target + " exceeded the " + op + " budget for present write candidates.");
    }
  }
  return violations;
};

const feature = (file: string) => "packages/core/workspace-features/src/" + file;
const scopedView = {
  source: "apps/cli/src/settings-select-default-registry.spec.ts",
  name: "shares working settings between invocation selection and workspace readers while preserving each lifetime",
};

/** Some commands consume a narrower live authority than Settings, Locks, Desired or Records. */
export const independentPort = (
  operation: {
    readonly route: string;
    readonly args: readonly string[];
    readonly exitCode: number;
    readonly outcome?: string | undefined;
  },
  operands: Readonly<Record<string, Counts>>,
  documents: readonly { readonly target: string; readonly outcome?: string | undefined }[],
  rows: readonly Pick<FirstWorkRow, "kind" | "operation" | "input" | "context">[],
) => {
  const { route, args, exitCode: exit, outcome } = operation;
  const file = (target: string) =>
    documents.filter((r) => r.target === "<workspace>/" + target).length;
  const projectFiles = Object.keys(operands).filter((p) => p.startsWith("<workspace>/"));
  if (route === "view" && args.some((a) => a.startsWith("@")))
    return {
      authority:
        "A fully qualified published identity selects Registry metadata; local lock and package inventory are unnecessary.",
      work: file("axm.json") <= 1 && file("axm.lock") === 0,
      cases: [
        scopedView,
        {
          source: feature("inspection/view/public-metadata-requires-no-management-access.spec.ts"),
          name: "reads a public index without a workspace service",
        },
      ],
    };
  if (route === "lock export")
    return {
      authority: "Export decodes the persisted lock at the selected workspace address.",
      work:
        file("axm.lock") === 1 &&
        file("axm.json") <= 1 &&
        !projectFiles.some((p) => p.startsWith("<workspace>/agent_extensions/")),
      cases: [
        {
          source: "apps/cli/src/direct-workspace-readers.test.ts",
          name: "lock export, typed view and agent selection share only the documents each operation demands",
        },
        {
          source: "apps/cli-e2e/src/lock-export.e2e.test.ts",
          name: "refuses a newer lock without repairing it",
        },
      ],
    };
  if (route === "discover")
    return {
      authority:
        "Dependency discovery reads the project's ecosystem manifests; recommendations use the selected provider.",
      work: documents.length === 0 && operands["<workspace>/package.json"]?.["readFile"] === 1,
      cases: [
        {
          source: feature(
            "discovery/discover/reports-companions-for-detected-dependencies.spec.ts",
          ),
          name: "runs actual manifest detection and filters an unrelated Registry response",
        },
        {
          source: feature("discovery/discover-clone-share.test.ts"),
          name: "shares one clone per revision while resolving each recommendation's own path",
        },
      ],
    };
  if (route === "share")
    return {
      authority: "Sharing inspects the selected Git checkout and its package manifests.",
      work:
        documents.length === 0 &&
        projectFiles.some((p) =>
          /\/(?:skill|hook|pack|subagent|knowledge|mcp|rule)\.json$/u.test(p),
        ),
      cases: [
        {
          source: feature("sharing/share-workspace.spec.ts"),
          name: "two metadata renderers share the selected repository facts and a new query sees its new tag",
        },
      ],
    };
  if (route === "hooks test")
    return {
      authority:
        "Hook testing fingerprints the selected package, runs its declared process, and fingerprints the current package before issuing a receipt.",
      work:
        file("axm.lock") === 0 &&
        projectFiles.some((p) => p.endsWith("/hook.json") && (operands[p]?.["readFile"] ?? 0) > 0),
      cases: [
        {
          source: feature("authoring/hooks/test-hook.test.ts"),
          name: "refuses a run whose hook rewrites its manifest",
        },
      ],
    };
  if (
    route === "setup" &&
    exit !== 0 &&
    args.includes("--instructions") &&
    args.some((arg) => arg.startsWith("../"))
  )
    return {
      authority:
        "First-use instructions reject a lexical escape after checking whether the selected settings already exist.",
      work:
        documents.length === 0 &&
        projectFiles.every((p) => p === "<workspace>/" || p === "<workspace>/axm.json") &&
        !Object.keys(operands).some((p) => p.startsWith("<home>/.axm/workspace")),
      cases: [
        {
          source: feature("configuration/setup/preview-resolves-inputs-without-prompts.spec.ts"),
          name: 'refuses invalid source {"fileName":"../outside.md"} before writes',
        },
        {
          source: feature("configuration/setup/rerun-preserves-existing-configuration.spec.ts"),
          name: "does not turn rerun options into a membership change",
        },
      ],
    };
  if (route === "setup" && exit === 0 && outcome === "no-op") {
    const packages = "<workspace>/agent_extensions";
    const source = packages + "/registry.agentxm.ai/@agentxm/skills/axm/src";
    const sourceCalls = operands[source] ?? {};
    const links = new Set(
      rows
        .filter(
          (row) =>
            row.kind === "metadata" &&
            row.operation.replace(/^promises\.|Sync$/gu, "") === "readlink" &&
            ["<workspace>/.agents/skills/axm", "<workspace>/.claude/skills/axm"].includes(
              row.input,
            ) &&
            row.context.nativeStatus === "success" &&
            row.context.nativeLinkReferent === source,
        )
        .map((row) => row.input),
    );
    return {
      authority:
        "Repeated setup reads selected settings and checks the bundled Skill's published links while preserving membership.",
      work:
        documents.length === 1 &&
        file("axm.json") === 1 &&
        projectFiles.every(
          (p) => p === source || (p !== packages && !p.startsWith(packages + "/")),
        ) &&
        Object.keys(sourceCalls).every((op) => op === "promises.stat") &&
        (sourceCalls["promises.stat"] ?? 0) <= links.size,
      cases: [
        {
          source: feature("configuration/setup/rerun-preserves-existing-configuration.spec.ts"),
          name: "does not turn rerun options into a membership change",
        },
        {
          source: feature("configuration/setup/bootstrap-workspace.test.ts"),
          name: "setup decisions and reporting share selected documents and directories until the next operation",
        },
      ],
    };
  }
  if (
    route === "setup" &&
    args.includes("--preview") &&
    exit === 0 &&
    documents.every((row) => row.target === "<workspace>/axm.lock" && row.outcome === "missing")
  )
    return {
      authority:
        "First-use setup checks selected project inputs. When instructions are requested it also reads the optional recorded alias rows.",
      work:
        documents.length <= 1 &&
        (operands["<workspace>/axm.json"]?.["access"] ?? 0) > 0 &&
        (documents.length === 1 || (operands["<workspace>/axm.lock"]?.["access"] ?? 0) > 0),
      cases: [
        {
          source: feature("configuration/setup/bootstrap-workspace.test.ts"),
          name: "setup discovers an instruction source added after publishing the selected settings",
        },
        {
          source: feature("configuration/setup/bootstrap-workspace.test.ts"),
          name: "setup decisions and reporting share selected documents and directories until the next operation",
        },
      ],
    };
  return undefined;
};
