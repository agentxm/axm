import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

import YAML from "yaml";

const read = (path) => readFileSync(path, "utf8");
const errors = [];
const ciWorkflow = read(".github/workflows/ci.yml");
const ciJobs = YAML.parse(ciWorkflow).jobs;
const releaseWorkflow = read(".github/workflows/publish.yml");
const nxManifest = JSON.parse(read("nx.json"));
const packageManifest = JSON.parse(read("package.json"));
const workspaceConfig = read("pnpm-workspace.yaml");
const projectManifest = JSON.parse(read("project.json"));
const cliE2eProjectManifest = JSON.parse(read("apps/cli-e2e/project.json"));
const workflowSources = readdirSync(".github/workflows")
  .filter((path) => /\.ya?ml$/u.test(path))
  .map((path) => [path, read(`.github/workflows/${path}`)]);
const mise = read("mise.toml");
const packageManagerPnpmVersion = /^pnpm@(\d+\.\d+\.\d+)$/u.exec(
  packageManifest.packageManager ?? "",
)?.[1];
const miseNodeVersion = /^node\s*=\s*"([^"]+)"$/mu.exec(mise)?.[1];
const miseBunVersion = /^bun\s*=\s*"([^"]+)"$/mu.exec(mise)?.[1];
const requireText = (subject, text, message) => {
  if (!subject.includes(text)) errors.push(message);
};
if (
  packageManagerPnpmVersion === undefined ||
  Number.parseInt(packageManagerPnpmVersion, 10) < 12
) {
  errors.push("package.json packageManager must pin an exact pnpm 12+ version");
} else {
  requireText(
    mise,
    `pnpm = "${packageManagerPnpmVersion}"`,
    "mise.toml pnpm version must match packageManager",
  );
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

  const releaseCorepackSetupCount =
    releaseWorkflow.split(`corepack prepare pnpm@${packageManagerPnpmVersion} --activate`).length -
    1;
  if (releaseCorepackSetupCount !== 2) {
    errors.push("both Windows release verification jobs must activate packageManager pnpm");
  }
  requireText(
    releaseWorkflow,
    "uses: ./.github/actions/setup-workspace",
    "the primary release job must use the canonical workspace toolchain setup",
  );
}

// The Windows release-verification matrices cannot use the setup-workspace
// composite — publish.yml records why — so those jobs duplicate mise.toml's
// toolchain versions instead of reading them. Hold the duplication to the
// authority so an installer or package is never verified on an undeclared
// toolchain.
if (miseNodeVersion !== undefined) {
  requireText(
    releaseWorkflow,
    `node-version: ${miseNodeVersion}`,
    "the Corepack installer-verification job must duplicate the mise.toml Node version exactly",
  );
}
if (miseBunVersion !== undefined) {
  requireText(
    releaseWorkflow,
    `bun-version: ${miseBunVersion}`,
    "the Corepack installer-verification job must duplicate the mise.toml Bun version exactly",
  );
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

const preflight = ciJobs["verify-pr-preflight"];
const proposedVerification = ciJobs["verify-pr"];
const mainCacheWarming = ciJobs["warm-main-caches"];
const usesAction = (job, action) => job?.steps.some((step) => step.uses?.startsWith(`${action}@`));
for (const job of [preflight, proposedVerification]) {
  if (
    !usesAction(job, "actions/cache/restore") ||
    usesAction(job, "actions/cache/save") ||
    usesAction(job, "actions/cache")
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
  !usesAction(mainCacheWarming, "actions/cache/save") ||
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

// Test worker count is a shared Vitest profile, not a per-script flag: a hosted
// runner and a developer workstation need different values from one contract.
// Vitest 5 removed the experimental filesystem module-cache option, so the
// profile owns only the worker policy now.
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

const cliE2eTargets = cliE2eProjectManifest.targets ?? {};
const aggregateDependencies = cliE2eTargets.e2e?.dependsOn ?? [];
for (const target of ["e2e-main", "binary-smoke", "install-verification"]) {
  if (!aggregateDependencies.includes(target)) {
    errors.push(`the aggregate E2E target must depend on cli-e2e:${target}`);
  }
  if (cliE2eTargets[target]?.parallelism !== false) {
    errors.push(`cli-e2e:${target} must run exclusively on its machine`);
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
