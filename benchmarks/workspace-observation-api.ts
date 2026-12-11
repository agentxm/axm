/** Reconcile the exported Effect operations with their independently measured execution boundaries. */
import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import * as ts from "typescript";
import {
  functionExecutions,
  implementationWitness,
  participation,
} from "./workspace-observation-participation.js";
import type { passedTestCases } from "./workspace-observation-direct.js";

const manifest = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      exports: Schema.Record(Schema.String, Schema.Struct({ "axm-source": Schema.String })),
    }),
  ),
);
const kinds = ["skills", "subagents", "rules", "hooks", "knowledge", "mcps", "packs"];
const typed = (op: string) => kinds.map((kind) => kind + " " + op);
const all = (op: string) => [op, ...typed(op)];
const pair = ["prepare", "previewOrApply"];
const composite = "candidate-and-composite-seals";
const writes = "admitted-direct-and-closure-writes";
const authored = "native-authoring-chosen-source";
const knowledge = "knowledge-discovery";
const inventory = "workspace-inventory";
const inspected = "selected-package-inspection";
const hookEvidence = "hook-execution-and-receipt";
const instructions = "instruction-discovery";
const setup = "setup-selected-scope";
const registry = "configured-source-and-logical-documents";

interface Allocation {
  readonly keys: ReadonlyArray<string>;
  readonly routes: ReadonlyArray<string>;
  readonly owners: ReadonlyArray<string>;
  readonly role: string;
}
const allocation = (
  module: string,
  name: string,
  methods: ReadonlyArray<string>,
  routes: ReadonlyArray<string>,
  owners: ReadonlyArray<string>,
  role = "operation",
): Allocation => ({
  keys: methods.map((method) => [module, name + (method ? "." + method : "")].join("/")),
  routes,
  owners,
  role,
});
// These package entry points are also callable before a root or typed CLI route
// has built its candidate. Keep the exported spellings explicit so additions fail.
const kindOperation = (
  module: string,
  names: ReadonlyArray<string>,
  routes: ReadonlyArray<string>,
  owners: ReadonlyArray<string>,
) => names.map((name) => allocation("kinds/" + module, name, [""], routes, owners));
const kindOperations: ReadonlyArray<Allocation> = [
  ...(
    [
      ["hooks", "Hook", "hooks"],
      ["instructions", "Rule", "rules"],
      ["knowledge", "Knowledge", "knowledge"],
      ["skills", "Skill", "skills"],
      ["subagents", "Subagent", "subagents"],
    ] as const
  ).flatMap(([module, kind, route]) => [
    ...kindOperation(
      module,
      ["parse" + kind + "UninstallRequest", "plan" + kind + "Uninstall"],
      ["uninstall", route + " uninstall"],
      [composite, writes],
    ),
    ...kindOperation(
      module,
      ["plan" + kind + "Install"],
      ["install", route + " install", "update", route + " update", "sync"],
      [registry, composite, writes],
    ),
  ]),
  ...kindOperation(
    "hooks",
    ["observeHookConfigurationHash"],
    ["hooks test", "hooks enable"],
    [hookEvidence],
  ),
  ...kindOperation("hooks", ["readHookEvidence"], ["hooks enable"], [hookEvidence]),
  ...kindOperation(
    "skills",
    ["planSkillInstallationStep"],
    ["install", "skills install", "sync"],
    ["skill-install-result-readback", writes],
  ),
  ...kindOperation(
    "skills",
    ["inspectSkillAgentArtifact"],
    ["setup", "skills install", "sync"],
    ["skill-install-result-readback", setup],
  ),
  ...kindOperation(
    "skills",
    ["installBundledAxmSkill"],
    ["setup", "skills install"],
    [setup, writes],
  ),
  ...kindOperation(
    "skills",
    ["planBundledAxmSkillInstall"],
    ["skills install"],
    [setup, composite],
  ),
  ...kindOperation(
    "mcp-connections",
    [
      "parseMcpServerInstallRequest",
      "resolveMcpServerSourceRequest",
      "discoverMcpServerRefs",
      "finalizeMcpServerInstallIntent",
    ],
    ["install", "mcps install"],
    [registry, "native-config-and-mcp"],
  ),
  ...kindOperation(
    "mcp-connections",
    ["planMcpServerInstall", "settleMcpSourceIdentityFor"],
    ["install", "mcps install", "mcps update", "sync"],
    [registry, "native-config-and-mcp", composite],
  ),
  ...kindOperation(
    "mcp-connections",
    ["planMcpServerUninstall"],
    ["uninstall", "mcps uninstall"],
    [composite, writes],
  ),
  ...kindOperation(
    "mcp-connections",
    ["materializeAuthoredMcpServer"],
    ["mcps new", "mcps import", "fork", "adopt"],
    [authored, writes],
  ),
  ...kindOperation(
    "packs",
    ["discoverPackRefs", "parsePackInstallRequest", "resolvePackSourceRequest", "planPackInstall"],
    ["install", "packs install"],
    [registry, composite],
  ),
  ...kindOperation(
    "packs",
    ["parsePackUninstallSelectors", "finalizePackUninstallIntent", "planPackUninstall"],
    ["uninstall", "packs uninstall"],
    [composite, writes],
  ),
  ...kindOperation(
    "packs",
    [
      "planSettledPack",
      "prepareConfiguredPackIntent",
      "readProposedGraph",
      "selectPackGraph",
      "validatePackGraphPostcondition",
    ],
    ["packs install", "packs update", "sync"],
    [registry, composite, writes],
  ),
];

const allocations = [
  ...kindOperations,
  allocation("lifecycle", "resolveRootActivationIntent", [""], ["enable", "disable"], [composite]),
  allocation(
    "lifecycle",
    "resolveRootUninstallIntent",
    [""],
    ["uninstall", "migrate"],
    [composite],
  ),
  ...(
    [
      ["EnableExtension", "enable"],
      ["DisableExtension", "disable"],
      ["UpdateExtensions", "update"],
      ["UninstallExtensions", "uninstall"],
    ] as const
  ).map(([name, route]) => allocation("lifecycle", name, pair, all(route), [composite, writes])),
  allocation(
    "lifecycle",
    "InstallExtensions",
    ["select", "plan", "previewOrApply"],
    all("install"),
    [composite, registry],
  ),
  allocation(
    "lifecycle",
    "InstallExtensions",
    ["prepare"],
    all("install"),
    [composite, registry],
    "Direct composition of source selection and planning",
  ),
  allocation("lifecycle", "InstallExtensions", ["prepareForComposite"], ["migrate"], [composite]),
  allocation("lifecycle", "UninstallExtensions", ["prepareForComposite"], ["migrate"], [composite]),
  allocation("lifecycle", "MigrateDeprecated", pair, ["migrate"], [composite, writes]),
  allocation("lifecycle", "PromoteAuthoredPack", pair, ["packs unpack"], [composite, writes]),
  allocation("lifecycle", "DemoteToExternalSource", pair, ["demote"], [composite, writes]),
  allocation("lifecycle", "HandoffSkills", pair, ["skills handoff"], ["skills-handoff-integrity"]),
  allocation("authoring", "CreateExtension", pair, typed("new"), [authored, composite]),
  allocation("authoring", "ForkExtension", pair, ["fork"], [authored, composite]),
  allocation("authoring", "AdoptExtension", pair, ["adopt"], ["adopt-in-place-or-move", authored]),
  allocation(
    "authoring",
    "ImportNativeExtension",
    pair,
    ["skills import", "subagents import", "hooks import", "mcps import"],
    [authored],
  ),
  allocation(
    "authoring",
    "ChangeAuthoredVersion",
    pair,
    ["version"],
    ["version-and-pack-edit-grammar"],
  ),
  allocation(
    "authoring",
    "ChangePackMembership",
    pair,
    ["packs add", "packs remove"],
    ["version-and-pack-edit-grammar"],
  ),
  allocation("authoring", "TestHook", ["run"], ["hooks test"], [hookEvidence]),
  allocation(
    "authoring",
    "ExportHook",
    pair,
    ["hooks export"],
    ["hook-export-source-and-resource-closure"],
  ),
  ...["authoringRefused", "authoringFailureToStepFailure", "authoringStepFailure"].map((name) =>
    allocation(
      "authoring",
      name,
      [""],
      ["adopt", "fork"],
      [authored],
      "Constructs a yieldable failure from supplied values",
    ),
  ),
  ...["prepare", "previewOrApply"].map((name) =>
    allocation(
      "publishing",
      name,
      [""],
      all("publish"),
      ["publish-payload-and-authorization"],
      "Direct alias of the publication operation",
    ),
  ),
  allocation("publishing", "PublishExtensions", pair, all("publish"), [
    "publish-payload-and-authorization",
  ]),
  allocation("publishing", "normalizeTypePublishSelection", [""], typed("publish"), [
    "publish-payload-and-authorization",
  ]),
  allocation(
    "publishing",
    "publishRefused",
    [""],
    ["publish"],
    ["publish-payload-and-authorization"],
    "Constructs a yieldable failure from supplied values",
  ),
  ...(
    [
      ["RetirePublishedVersion", "yank"],
      ["RetirePublishedVersion", "unyank"],
      ["ArchivePublishedExtension", "archive"],
      ["ArchivePublishedExtension", "unarchive"],
      ["DeprecatePublishedExtension", "deprecate"],
      ["DeprecatePublishedExtension", "undeprecate"],
      ["VerifyPublishedReleases", "verify"],
    ] as const
  ).map(([name, route]) =>
    allocation(
      "publishing",
      name,
      [route],
      [route],
      [],
      "Registry-authoritative operation with independently recorded dispatch and provider work",
    ),
  ),
  allocation(
    "publishing",
    "RetirePublishedVersion",
    ["parseExactVersionReference"],
    ["yank", "unyank"],
    [],
    "Exact-version admission before Registry mutation",
  ),
  ...["status", "set", "reconcile"].map((method) =>
    allocation(
      "publishing",
      "ManagePublishedVisibility",
      [method],
      ["visibility " + method],
      ["visibility-remote-and-authored-intent"],
    ),
  ),
  allocation(
    "configuration",
    "WorkspaceInitializationInteraction",
    [
      "selectAgents",
      "confirmInstructionSync",
      "selectInstructionSource",
      "confirmSetupPlan",
      "presentAgentScan",
      "presentSetupPlan",
    ],
    ["setup"],
    [setup],
    "Interaction port for first-use choices and presentation",
  ),
  allocation(
    "configuration",
    "SetupWorkspace",
    ["prepare", "previewOrApply", "report"],
    ["setup"],
    [setup],
  ),
  allocation(
    "configuration",
    "prepareSetupWorkspace",
    [""],
    ["setup"],
    [setup],
    "Direct alias of setup preparation",
  ),
  allocation(
    "configuration",
    "configurationRefused",
    [""],
    ["setup", "hooks configure"],
    [setup, writes],
    "Constructs a yieldable failure from supplied values",
  ),
  allocation(
    "configuration",
    "validateAgentIds",
    [""],
    ["agents capabilities"],
    [],
    "Agent catalog admission without workspace state",
  ),
  allocation(
    "configuration",
    "ConfigureAgents",
    ["list"],
    ["agents list"],
    ["configured-agent-list"],
  ),
  ...["add", "remove"].map((method) =>
    allocation(
      "configuration",
      "ConfigureAgents." + method,
      pair,
      ["agents " + method],
      ["configured-agent-membership-write"],
    ),
  ),
  allocation(
    "configuration",
    "ManageInstructions",
    ["status"],
    ["instructions status"],
    [instructions],
  ),
  allocation(
    "configuration",
    "ManageInstructions",
    pair,
    ["instructions enable", "instructions disable"],
    [instructions, writes],
  ),
  allocation(
    "configuration",
    "AdoptInstructionRegion",
    pair,
    ["instructions adopt"],
    [instructions, writes],
  ),
  allocation("configuration", "AddInlineMcpServer", pair, ["mcps add"], [writes]),
  allocation(
    "configuration",
    "AdoptMcpServers",
    ["discover"],
    ["mcps import"],
    ["native-config-and-mcp"],
  ),
  allocation("configuration", "AdoptMcpServers", pair, ["mcps adopt"], [writes]),
  allocation("configuration", "ConfigureHook", pair, ["hooks configure"], [writes]),
  allocation("inspection", "ListExtensions", ["query"], all("list"), [inventory]),
  ...(
    [
      ["listHooks", "hooks"],
      ["listMcpServers", "mcps"],
      ["listPacks", "packs"],
      ["listRules", "rules"],
      ["listSkills", "skills"],
      ["listSubagents", "subagents"],
    ] as const
  ).map(([name, kind]) => allocation("inspection", name, [""], [kind + " list"], [inventory])),
  allocation("inspection", "ListKnowledge", ["query"], ["knowledge list"], [inventory]),
  allocation("inspection", "RenderSubagent", ["query"], ["subagents show"], [inspected]),
  allocation("inspection", "LocalInspection", ["query"], all("show"), [inspected]),
  allocation("inspection", "checkLocal", [""], all("check"), [inspected, "projection-invariants"]),
  allocation(
    "inspection",
    "parseCheckSelection",
    [""],
    ["check"],
    [inspected],
    "Check selection admission",
  ),
  allocation("inspection", "ViewExtension", ["read"], ["view"], ["published-view"]),
  allocation("inspection", "resolveViewRegistry", [""], ["view", "verify"], ["published-view"]),
  allocation("inspection", "resolveViewHandle", [""], ["view"], ["published-view"]),
  allocation("inspection", "ExportLock", ["query"], ["lock export"], ["persisted-lock-export"]),
  allocation(
    "inspection",
    "exportAcceptedResolutions",
    [""],
    ["lock export"],
    ["persisted-lock-export"],
    "Projection of the supplied persisted document",
  ),
  allocation("linting", "lintSelectedSubjects", [""], all("check"), ["projection-invariants"]),
  allocation(
    "linting",
    "LintWorkspace",
    ["admit", "query", "fix"],
    ["lint"],
    ["staged-local-lint", writes],
  ),
  allocation("linting", "queryLintWorkspace", [""], ["lint"], ["staged-local-lint"]),
  allocation("discovery", "DiscoverExtensions", ["query"], ["discover"], ["source-selection"]),
  allocation(
    "sync",
    "SyncWorkspace",
    pair,
    ["sync"],
    ["instruction-discovery", "projection-invariants", writes],
  ),
  allocation("sync", "SyncWorkspace", ["assessLocalMaterialization"], all("check"), [
    "projection-invariants",
  ]),
  allocation(
    "sync",
    "SyncWorkspace",
    ["planMaterialization"],
    ["agents add"],
    ["configured-agent-membership-write"],
  ),
  allocation(
    "sync",
    "SyncWorkspace",
    ["planAgentWithdrawal"],
    ["agents remove"],
    ["configured-agent-membership-write"],
  ),
  allocation(
    "knowledge-query",
    "reportKnowledgeDiscoveryCapabilities",
    [""],
    ["knowledge concepts capabilities"],
    [knowledge],
  ),
  allocation("knowledge-query", "lintKnowledge", [""], ["knowledge lint"], [knowledge]),
  ...["get", "query", "resolve", "related"].map((method) =>
    allocation(
      "knowledge-query",
      "KnowledgeDiscovery",
      [method],
      ["knowledge concepts " + method],
      [knowledge],
    ),
  ),
  allocation(
    "knowledge-query",
    "KnowledgeIndex",
    ["makeSnapshot", "query"],
    ["knowledge concepts query"],
    [knowledge],
    "Search-index port over the selected installed corpus",
  ),
  allocation("sharing", "ShareWorkspace", ["query"], ["share"], ["share-tagged-git-and-workspace"]),
];

interface Operation {
  readonly key: string;
  readonly source: string;
  readonly line: number;
  readonly definition: string;
  readonly definitionLine: number;
  readonly witness: ReturnType<typeof implementationWitness>;
}
const exportedOperations = (
  repo: string,
  packageName: "workspace-features" | "extension-kinds",
) => {
  const base = path.join(repo, "packages/core", packageName);
  const config = path.join(base, "tsconfig.lib.json");
  const read = ts.readConfigFile(config, ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, "\n"));
  const project = ts.parseJsonConfigFileContent(read.config, ts.sys, base, {}, config);
  if (project.errors.length)
    throw new Error(
      project.errors
        .map((item) => ts.flattenDiagnosticMessageText(item.messageText, "\n"))
        .join("\n"),
    );
  const program = ts.createProgram({
    rootNames: project.fileNames,
    options: project.options,
    ...(project.projectReferences ? { projectReferences: project.projectReferences } : {}),
  });
  const checker = program.getTypeChecker();
  const result: Operation[] = [];
  const declaration = (symbol: ts.Symbol) =>
    symbol.declarations?.find(
      (node) => ts.isFunctionDeclaration(node) && node.body !== undefined,
    ) ??
    symbol.valueDeclaration ??
    symbol.declarations?.[0];
  const effect = (type: ts.Type) => type.getProperty("~effect/Effect") !== undefined;
  const add = (key: string, node: ts.Node) => {
    const file = node.getSourceFile();
    const symbol = ts.isShorthandPropertyAssignment(node)
      ? checker.getShorthandAssignmentValueSymbol(node)
      : ts.isPropertyAssignment(node) && ts.isIdentifier(node.initializer)
        ? checker.getSymbolAtLocation(node.initializer)
        : undefined;
    const implementation =
      symbol &&
      declaration(symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
    let selected = implementation ?? node;
    const visited = new Set<ts.Node>();
    while (
      ts.isVariableDeclaration(selected) &&
      selected.initializer &&
      ts.isIdentifier(selected.initializer)
    ) {
      if (visited.has(selected)) throw new Error("Circular exported operation alias " + key);
      visited.add(selected);
      const alias = checker.getSymbolAtLocation(selected.initializer);
      const origin =
        alias &&
        declaration(alias.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(alias) : alias);
      if (!origin) throw new Error("Unresolved exported operation alias " + key);
      selected = origin;
    }
    const definition = selected.getSourceFile();
    result.push({
      key,
      source: path.relative(repo, file.fileName),
      line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      definition: path.relative(repo, definition.fileName),
      definitionLine: definition.getLineAndCharacterOfPosition(selected.getStart()).line + 1,
      witness: implementationWitness(repo, key, selected),
    });
  };
  const object = (node: ts.Declaration) => {
    let value =
      ts.isVariableDeclaration(node) || ts.isPropertyAssignment(node)
        ? node.initializer
        : undefined;
    while (
      value &&
      (ts.isAsExpression(value) ||
        ts.isSatisfiesExpression(value) ||
        ts.isParenthesizedExpression(value))
    )
      value = value.expression;
    return value && ts.isObjectLiteralExpression(value);
  };
  const inspect = (key: string, type: ts.Type, node: ts.Declaration, descend: boolean) => {
    const results = type
      .getCallSignatures()
      .map((signature) => checker.getReturnTypeOfSignature(signature));
    if (results.some((result) => result.getProperty("then") !== undefined && !effect(result))) {
      throw new Error(
        "Asynchronous public feature entry requires an explicit execution allocation: " + key,
      );
    }
    if ((effect(type) && !ts.isClassDeclaration(node)) || results.some(effect)) {
      add(key, node);
      return;
    }
    if (!descend) return;
    for (const member of checker.getPropertiesOfType(type)) {
      const child = declaration(member);
      if (child)
        inspect(
          key + "." + member.name,
          checker.getTypeOfSymbolAtLocation(member, child),
          child,
          Boolean(object(child)) ||
            (ts.isPropertySignature(child) &&
              child.type !== undefined &&
              ts.isTypeLiteralNode(child.type)),
        );
    }
  };
  for (const [entry, target] of Object.entries(
    manifest(fs.readFileSync(path.join(base, "package.json"), "utf8")).exports,
  )) {
    if (entry.endsWith("/testing") || entry.endsWith("/live")) continue;
    const file = program.getSourceFile(path.resolve(base, target["axm-source"]));
    const module = file && checker.getSymbolAtLocation(file);
    if (!module) throw new Error("Missing feature source module " + entry);
    for (const symbol of checker.getExportsOfModule(module)) {
      const exported =
        symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      const node = declaration(exported);
      if (!node || !(exported.flags & ts.SymbolFlags.Value)) continue;
      const key =
        (packageName === "extension-kinds" ? "kinds/" : "") + entry.slice(2) + "/" + symbol.name;
      if (ts.isClassDeclaration(node)) {
        for (const clause of node.heritageClauses ?? [])
          for (const parent of clause.types) {
            const constructor = parent.expression;
            if (!ts.isCallExpression(constructor) || !ts.isCallExpression(constructor.expression))
              continue;
            const service = constructor.expression;
            if (
              !ts.isPropertyAccessExpression(service.expression) ||
              service.expression.name.text !== "Service"
            )
              continue;
            const shape = service.typeArguments?.[1];
            if (!shape) throw new Error("Missing declared Effect service shape for " + key);
            inspect(key, checker.getTypeFromTypeNode(shape), node, true);
          }
      } else
        inspect(
          key,
          checker.getTypeOfSymbolAtLocation(exported, node),
          node,
          Boolean(object(node)),
        );
    }
  }
  return result.sort((left, right) => left.key.localeCompare(right.key));
};

export const publicFeatureOperations = (
  repo: string,
  boundaries: ReadonlyArray<{ readonly route: string; readonly complete: boolean }>,
  direct: ReadonlyArray<{ readonly id: string; readonly complete: boolean }>,
  native: ReturnType<typeof passedTestCases>,
) => {
  const functions = functionExecutions(repo, native.runs);
  const routes = new Map(boundaries.map((row) => [row.route, row.complete]));
  const owners = new Map(direct.map((row) => [row.id, row.complete]));
  const issues: string[] = [];
  const assigned = new Map<string, Allocation>();
  for (const row of allocations)
    for (const key of row.keys) {
      if (assigned.has(key)) issues.push("Duplicate feature operation allocation " + key);
      assigned.set(key, row);
    }
  const entries = [
    ...exportedOperations(repo, "workspace-features"),
    ...exportedOperations(repo, "extension-kinds"),
  ].map((operation) => {
    const row = assigned.get(operation.key);
    assigned.delete(operation.key);
    const runtime = participation(operation.witness, functions, native.has);
    const complete =
      runtime.observed &&
      row !== undefined &&
      row.routes.length > 0 &&
      row.routes.every((route) => routes.get(route) === true) &&
      row.owners.every((id) => owners.get(id) === true);
    if (!complete) issues.push("Unverified public feature operation " + operation.key);
    return {
      ...operation,
      role: row?.role,
      routes: row?.routes,
      owners: row?.owners,
      participation: runtime,
      complete,
    };
  });
  for (const key of assigned.keys())
    issues.push("Stale public feature operation allocation " + key);
  return { entries, issues };
};
