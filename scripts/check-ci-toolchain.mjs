import { execFileSync } from "node:child_process";
import { existsSync, globSync, readdirSync, readFileSync } from "node:fs";

import YAML from "yaml";
import { nodeLineErrors, runtimePinsFromMise } from "./ci-toolchain.ts";

const read = (path) => readFileSync(path, "utf8");
const errors = [];
const ciWorkflow = read(".github/workflows/ci.yml");
const ciJobs = YAML.parse(ciWorkflow).jobs;
const releaseJobs = YAML.parse(read(".github/workflows/publish.yml")).jobs;
const nxManifest = JSON.parse(read("nx.json"));
const packageManifest = JSON.parse(read("package.json"));
const workspaceConfig = read("pnpm-workspace.yaml");
const projectManifest = JSON.parse(read("project.json"));
const cliE2eProjectManifest = JSON.parse(read("apps/cli-e2e/project.json"));
const workflowSources = readdirSync(".github/workflows")
  .filter((path) => /\.ya?ml$/u.test(path))
  .map((path) => [path, read(`.github/workflows/${path}`)]);
const pins = runtimePinsFromMise(read("mise.toml"));
const packageManagerPnpmVersion = /^pnpm@(\d+\.\d+\.\d+)$/u.exec(
  packageManifest.packageManager ?? "",
)?.[1];
const actionStep = (job, action) =>
  job?.steps.find((step) => step.uses === action || step.uses?.startsWith(`${action}@`));
const requireText = (subject, text, message) => {
  if (!subject.includes(text)) errors.push(message);
};
if (
  packageManagerPnpmVersion === undefined ||
  Number.parseInt(packageManagerPnpmVersion, 10) < 12
) {
  errors.push("package.json packageManager must pin an exact pnpm 12+ version");
} else {
  if (pins.pnpm !== packageManagerPnpmVersion) {
    errors.push("mise.toml pnpm version must match packageManager");
  }
  try {
    const activePnpmVersion = execFileSync("pnpm", ["--version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
      timeout: 10_000,
    }).trim();
    if (activePnpmVersion !== packageManagerPnpmVersion) {
      errors.push(`pnpm on PATH is ${activePnpmVersion}; expected ${packageManagerPnpmVersion}`);
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    errors.push(`pnpm version verification failed: ${detail}`);
  }
}

// Read the expanded steps so the same checks cover both Windows-capable matrices.
const release = releaseJobs.release;
if (
  !actionStep(release, "./.github/actions/setup-workspace") ||
  release.outputs?.toolchain !== "${{ steps.release_meta.outputs.toolchain }}"
) {
  errors.push("the release tooling checkout must supply the verifier toolchain");
}
const verifierPin = (tool) => `\${{ fromJSON(needs.release.outputs.toolchain).${tool} }}`;
for (const name of ["install-verify", "package-verify"]) {
  const job = releaseJobs[name];
  const corepack = job?.steps.find((step) => step.run?.includes("corepack enable"));
  if (
    job?.env?.COREPACK_ENABLE_PROJECT_SPEC !== "0" ||
    actionStep(job, "actions/setup-node")?.with?.["node-version"] !== verifierPin("node") ||
    !corepack?.run.includes(`corepack prepare pnpm@${verifierPin("pnpm")} --activate`) ||
    actionStep(job, "oven-sh/setup-bun")?.with?.["bun-version"] !== verifierPin("bun")
  ) {
    errors.push(`${name} must use the release toolchain with Corepack for pnpm`);
  }
}

// One published name per unit of work: workflows reach this checker through
// `pnpm run check:ci-toolchain`, never through its script path.
for (const [workflowPath, source] of workflowSources) {
  if (source.includes("node scripts/check-ci-toolchain.mjs")) {
    errors.push(
      `${workflowPath} must invoke the published check:ci-toolchain name, not the checker's script path`,
    );
  }
}

for (const text of [
  "verifyDepsBeforeRun: error",
  "pmOnFail: ignore",
  "allowBuilds:",
  '"@swc/core": true',
  "nx: true",
  "minimumReleaseAge: 1440",
  '- "@agentxm/*"',
  "- axm.sh",
]) {
  requireText(workspaceConfig, text, `pnpm-workspace.yaml is missing ${text}`);
}
if (workspaceConfig.includes("onlyBuiltDependencies:")) {
  errors.push("pnpm-workspace.yaml must use pnpm 12 allowBuilds");
}

// Supply-chain exceptions name packages the dependency graph actually holds, so
// a removal or version bump cannot leave a stale build or release-age grant behind.
const workspaceManifest = YAML.parse(workspaceConfig) ?? {};
const lockedPackages = new Set(Object.keys(YAML.parse(read("pnpm-lock.yaml"))?.packages ?? {}));
const lockedNames = new Set([...lockedPackages].map((key) => key.slice(0, key.indexOf("@", 1))));
for (const name of Object.keys(workspaceManifest.allowBuilds ?? {})) {
  if (!lockedNames.has(name)) {
    errors.push(
      `pnpm-workspace.yaml allowBuilds names ${name}, which pnpm-lock.yaml does not hold`,
    );
  }
}
for (const entry of workspaceManifest.minimumReleaseAgeExclude ?? []) {
  const versionAt = entry.indexOf("@", 1);
  if (versionAt === -1) continue;
  const name = entry.slice(0, versionAt);
  for (const version of entry.slice(versionAt + 1).split("||")) {
    const locked = `${name}@${version.trim()}`;
    if (!lockedPackages.has(locked)) {
      errors.push(
        `pnpm-workspace.yaml minimumReleaseAgeExclude names ${locked}, which pnpm-lock.yaml does not hold`,
      );
    }
  }
}

// One Node line: the manifests the workspace declares share a floor that the
// mise pin and the ambient Node types both satisfy.
const workspaceManifestPaths = [
  "package.json",
  ...globSync((workspaceManifest.packages ?? []).map((pattern) => `${pattern}/package.json`)),
].sort();
errors.push(
  ...nodeLineErrors({
    pin: pins.node,
    engines: workspaceManifestPaths.map((path) => [path, JSON.parse(read(path)).engines?.node]),
    typesNode: workspaceManifest.catalog?.["@types/node"],
  }),
);

const preflight = ciJobs["verify-pr-preflight"];
const proposedVerification = ciJobs["verify-pr"];
const mainCacheWarming = ciJobs["warm-main-caches"];
for (const job of [preflight, proposedVerification]) {
  if (
    !actionStep(job, "actions/cache/restore") ||
    actionStep(job, "actions/cache/save") ||
    actionStep(job, "actions/cache")
  ) {
    errors.push("proposed-change verification must restore caches without saving them");
  }
}
if (
  preflight?.strategy !== undefined ||
  preflight?.["continue-on-error"] ||
  !proposedVerification?.needs?.includes("verify-pr-preflight") ||
  proposedVerification?.if !== undefined
) {
  errors.push("source partitions must depend on a single successful proposed-change preflight");
}
if (
  !actionStep(mainCacheWarming, "actions/cache/save") ||
  mainCacheWarming.if !==
    "github.event_name == 'schedule' || (inputs.verify_sha && github.ref == 'refs/heads/main')"
) {
  errors.push("scheduled and exact default-branch CI must produce the shared dependency cache");
}

if (packageManifest.scripts?.["generate:check"]?.includes("format:check")) {
  errors.push("generate:check must not duplicate the PR formatting check");
}

if (
  !nxManifest.targetDefaults?.test?.outputs?.includes("{workspaceRoot}/test-results/{projectName}")
) {
  errors.push("cached test targets must restore their JUnit reports");
}

if (!projectManifest.targets?.test?.outputs?.includes("{workspaceRoot}/test-results/scripts")) {
  errors.push("the cached root test target must restore its JUnit report");
}

const workspaceCi = packageManifest.scripts?.["ci:workspace"] ?? "";
requireText(workspaceCi, "pnpm run format:check", "workspace CI must retain formatting");
const auditGate = projectManifest.targets?.["audit:dependencies"];
if (
  auditGate?.cache !== false ||
  auditGate.options?.command !== "pnpm audit --prod --audit-level high"
) {
  errors.push("the production advisory gate must be fresh and fail on high or critical findings");
}
const auditReport = projectManifest.targets?.["audit:report"];
if (
  auditReport?.cache !== false ||
  auditReport.options?.command !== "pnpm audit --audit-level low"
) {
  errors.push("the full advisory report must run fresh at every severity");
}
requireText(
  workspaceCi,
  "pnpm exec nx run axm:audit:dependencies",
  "ci:workspace must run the audit gate",
);
const preflightStep = (command) => {
  const runs = (step) => step.run?.includes(command);
  const steps = preflight?.steps.filter(runs) ?? [];
  if (steps.length !== 1 || proposedVerification?.steps.some(runs)) {
    errors.push(`proposed changes must run ${command} once before partitioning`);
  }
  return steps[0];
};
const plan = preflightStep("pnpm run release:plan:check");
const prerequisites = preflightStep("pnpm run verify:pr:preflight");
const report = preflightStep("pnpm exec nx run axm:audit:report");
if (
  plan?.if !== "needs.classify.outputs.release-preparation != 'true'" ||
  plan?.["continue-on-error"] ||
  prerequisites?.if !== undefined ||
  prerequisites?.["continue-on-error"]
) {
  errors.push(
    "require the audited prerequisites and exempt only release preparation from planning",
  );
}
if (
  report?.if !== "always() && steps.install.outcome == 'success'" ||
  report?.["continue-on-error"] !== true
) {
  errors.push("report all advisories after a successful install without blocking verification");
}
requireText(
  packageManifest.scripts?.ci ?? "",
  "pnpm run ci:workspace",
  "full CI must compose the workspace phase",
);
requireText(
  packageManifest.scripts?.ci ?? "",
  "pnpm run test:e2e",
  "full CI must compose the E2E phase",
);

// repository-task-interface.test.ts owns the verify:* composition and phase
// target lists; this checker keeps only the guards that test does not hold.
const workspaceVerification = packageManifest.scripts?.["verify:workspace"] ?? "";
const affectedVerification = packageManifest.scripts?.["verify:affected"] ?? "";
if (affectedVerification.includes("-t e2e")) {
  errors.push("verify:affected must remain the fast source-only confidence gate");
}

// Sharded hosted partitions cannot call the published script, which runs every
// target in one invocation, so they restate its target list across two Nx
// commands. Together those commands must select exactly the script's targets.
const nxTargets = (source, selection) =>
  [...source.matchAll(new RegExp(`nx ${selection} -t ((?:[\\w:-]+ ?)+)`, "gu"))]
    .flatMap((match) => match[1].trim().split(" "))
    .filter((target) => !target.startsWith("-"))
    .sort();
for (const [name, script, selection, job, stepName] of [
  ["verify:affected", affectedVerification, "affected", "verify-pr", "Verify affected source"],
  ["verify:workspace", workspaceVerification, "run-many", "verify-main", "Verify workspace"],
]) {
  const published = nxTargets(script.split("&&")[1] ?? "", selection);
  const sharded = nxTargets(
    ciJobs[job]?.steps.find((step) => step.name === stepName)?.run ?? "",
    selection,
  );
  if (published.length === 0 || published.join(" ") !== sharded.join(" ")) {
    errors.push(
      `ci.yml ${job} must shard exactly the ${name} targets (${published.join(" ")}); found ${sharded.join(" ")}`,
    );
  }
}

// Test execution is one shared Vitest profile, not a per-script flag: a hosted
// runner and a developer workstation need different worker counts from one
// contract. Hosted jobs may narrow the count through VITEST_MAX_WORKERS, which
// Vitest applies over configured values.
const testExecutionProfile = read("tools/test-reporting/src/execution.ts");
requireText(
  testExecutionProfile,
  'process.env["CI"] ? 2 :',
  "tools/test-reporting/src/execution.ts must retain the shared test execution worker profile",
);

for (const [name, source] of [
  ["verify:workspace", workspaceVerification],
  ["verify:affected", affectedVerification],
]) {
  if (source.includes("--maxWorkers")) {
    errors.push(
      `${name} must take its worker count from the shared test execution profile, not a pinned flag`,
    );
  }
}

if (nxManifest.parallel !== 2) {
  errors.push("the local Nx default must bound workspace task concurrency at two");
}

// The aggregate E2E target names what complete CLI E2E means; hosted CI runs
// its members as separate partitions, so every member needs a partition.
const cliE2eTargets = cliE2eProjectManifest.targets ?? {};
const aggregateDependencies = cliE2eTargets.e2e?.dependsOn ?? [];
const e2ePartitionCommands = (ciJobs["verify-e2e"]?.strategy?.matrix?.include ?? []).map(
  (partition) => (partition.command ?? "").split(/\s+/u),
);
if (aggregateDependencies.length === 0) {
  errors.push("the aggregate E2E target must name its component targets");
}
for (const target of aggregateDependencies) {
  if (cliE2eTargets[target]?.parallelism !== false) {
    errors.push(`cli-e2e:${target} must run exclusively on its machine`);
  }
  const partitioned = e2ePartitionCommands.some(
    (command) =>
      command.includes(`cli-e2e:${target}`) ||
      (command.includes("cli-e2e") &&
        command.indexOf("--projects") === command.indexOf("cli-e2e") - 1 &&
        command.includes(target)),
  );
  if (!partitioned) {
    errors.push(`ci.yml verify-e2e must run cli-e2e:${target} in one of its partitions`);
  }
}
// The latency partition measures on an otherwise idle runner: it owns its
// worker count, and it never gates a run that produces release artifacts.
const e2eVerification = ciJobs["verify-e2e"];
if (!/^\s*maxWorkers: 1,$/mu.test(read("apps/cli-e2e/vitest.performance.config.ts"))) {
  errors.push("the CLI E2E performance configuration must declare a single worker");
}
if (e2eVerification?.env?.VITEST_MAX_WORKERS !== "${{ matrix.id != 'performance' && '2' || '' }}") {
  errors.push(
    "ci.yml verify-e2e must clear VITEST_MAX_WORKERS for the performance partition so its configuration governs",
  );
}
requireText(
  e2eVerification?.env?.PARTITION_SELECTED ?? "",
  "needs.classify.outputs.release-artifacts != 'true'",
  "ci.yml verify-e2e must not select full-only partitions for release-artifact runs",
);

// Documentation-only changes run dotspec and the checks for command references,
// citations and performance targets. The separate suite needs exactly the
// package builds imported by those checks and their configuration.
const documentationTarget = projectManifest.targets["test:documentation"];
const documentationFiles = [
  "scripts/markdown-command-references.test.ts",
  "scripts/documentation-requirement-citations.test.ts",
  "scripts/cli-quality-targets.test.ts",
  "scripts/acceptance-time.test.ts",
];
const documentationCommand = documentationTarget?.options?.command ?? "";
const documentationConfig = /^pnpm exec vitest run --config (\S+)$/u.exec(
  documentationCommand,
)?.[1];
const documentationConfigSource =
  documentationConfig === undefined ? undefined : read(documentationConfig);
if (documentationConfigSource === undefined) {
  errors.push("axm:test:documentation must run Vitest with only its own configuration");
} else {
  const included = /\binclude: \[([^\]]*)\]/u.exec(documentationConfigSource)?.[1] ?? "";
  const includedFiles = [...included.matchAll(/["']([^"']+)["']/gu)]
    .map((match) => `scripts/${match[1]}`)
    .toSorted();
  if (includedFiles.join() !== documentationFiles.toSorted().join()) {
    errors.push(`${documentationConfig} must include exactly ${documentationFiles.join(" and ")}`);
  }
  if (!documentationConfigSource.includes('suite: "scripts-documentation"')) {
    errors.push(`${documentationConfig} must report to the scripts-documentation suite`);
  }
  if (/\bconditions\b/u.test(documentationConfigSource)) {
    // Export resolution below assumes the default condition set.
    errors.push(`${documentationConfig} must not set export conditions`);
  }
}
if (!documentationTarget?.outputs?.includes("{workspaceRoot}/test-results/scripts-documentation")) {
  errors.push("axm:test:documentation must declare its own results directory");
}
const documentationSteps = (ciJobs.documentation?.steps ?? []).map((step) => step.run ?? "");
if (
  !documentationSteps.some((run) =>
    /^pnpm exec nx run axm:test:documentation(?: --outputStyle=static)?$/u.test(run.trim()),
  )
) {
  errors.push("ci.yml documentation must run axm:test:documentation and let it order its builds");
}

// Follows the runtime imports of the documentation checks and their Vitest
// configuration. A workspace entry that resolves to source is followed; one
// that resolves to build output is a prerequisite the target must own. Vitest
// loads setup files and reporters by path, so a string that names an existing
// sibling TypeScript file is followed as well.
const workspaceEntries = new Map(
  globSync((workspaceManifest.packages ?? []).map((pattern) => `${pattern}/package.json`)).map(
    (manifestPath) => {
      const root = manifestPath.slice(0, -"/package.json".length);
      const manifest = JSON.parse(read(manifestPath));
      return [manifest.name, { root, exports: manifest.exports ?? {} }];
    },
  ),
);
const runtimeImports = (source) =>
  [
    ...source.matchAll(/^(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']/gmu),
    ...source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/gu),
  ].map((match) => match[1]);
const pathLoadedSources = (file, source) =>
  [...source.matchAll(/["']([\w.-]+\.ts)["']/gu)]
    .map((match) => new URL(match[1], `file:///${file}`).pathname.slice(1))
    .filter((candidate) => existsSync(candidate));
const builtDocumentationImports = new Set();
const visitedDocumentationSources = new Set();
const pendingDocumentationSources = [...documentationFiles, documentationConfig ?? []].flat();
while (pendingDocumentationSources.length > 0) {
  const file = pendingDocumentationSources.pop();
  if (visitedDocumentationSources.has(file)) continue;
  visitedDocumentationSources.add(file);
  const source = read(file);
  pendingDocumentationSources.push(...pathLoadedSources(file, source));
  for (const specifier of runtimeImports(source)) {
    if (specifier.startsWith(".")) {
      pendingDocumentationSources.push(
        new URL(specifier.replace(/\.js$/u, ".ts"), `file:///${file}`).pathname.slice(1),
      );
      continue;
    }
    const name = specifier.split("/", specifier.startsWith("@") ? 2 : 1).join("/");
    const entry = workspaceEntries.get(name);
    if (entry === undefined) continue;
    const exported = entry.exports[`.${specifier.slice(name.length)}`];
    const resolved = typeof exported === "string" ? exported : exported?.default;
    if (typeof resolved !== "string") {
      errors.push(`${file} imports ${specifier}, which ${name} does not export`);
    } else if (resolved.startsWith("./dist/")) {
      builtDocumentationImports.add(`${JSON.parse(read(`${entry.root}/project.json`)).name}:build`);
    } else {
      pendingDocumentationSources.push(`${entry.root}/${resolved.slice(2)}`);
    }
  }
}
const ownedDocumentationBuilds = new Set(documentationTarget?.dependsOn ?? []);
if (
  !ownedDocumentationBuilds.delete("check:dotspec") ||
  projectManifest.targets["check:dotspec"]?.cache !== false ||
  projectManifest.targets["check:dotspec"]?.options?.command !== "dotspec check"
) {
  errors.push("axm:test:documentation must run a fresh dotspec check");
}
for (const build of builtDocumentationImports) {
  if (!ownedDocumentationBuilds.has(build)) {
    errors.push(`axm:test:documentation imports build output it does not depend on: ${build}`);
  }
}
for (const build of ownedDocumentationBuilds) {
  if (!builtDocumentationImports.has(build)) {
    errors.push(`axm:test:documentation depends on a build its files do not import: ${build}`);
  }
}

if (cliE2eTargets["e2e-main"]?.cache !== false) {
  errors.push("cli-e2e:e2e-main must remain a fresh, non-cacheable observation leaf");
}
if (!cliE2eTargets["e2e-main"]?.dependsOn?.includes("cli:compile-host")) {
  errors.push("cli-e2e:e2e-main must reuse the graph-owned compiled host artifact");
}
if (cliE2eTargets.e2e?.executor !== "nx:noop") {
  errors.push("the aggregate E2E target must delegate to its component target graph");
}
for (const text of ["generate:check", "sync:check", "format:check"]) {
  if (affectedVerification.includes(text)) {
    errors.push(`verify:affected must leave clean-checkout ${text} to CI`);
  }
}

for (const text of ["Required CI failures", "GITHUB_STEP_SUMMARY"]) {
  requireText(
    ciWorkflow,
    text,
    `Required CI rollup must report actionable failure details via ${text}`,
  );
}

if (errors.length > 0) {
  for (const error of errors) console.error(`- ${error}`);
  process.exitCode = 1;
} else {
  console.log("AXM native CI toolchain and verification contracts are valid");
}
