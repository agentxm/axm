/**
 * The aggregate verification gate: continuous integration runs on every pull
 * request and selected main revision, and one always-run `required` job aggregates every
 * gating job so a skipped or failed check can never disappear from the verdict.
 *
 * Supersedes the retired specification identity
 * `system/process/merges-require-aggregate-verification`
 * (see `specifications/disposition-ledger.json`). Main integration has no
 * host-required status check; what the repository declares is this workflow
 * shape.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";
import YAML from "yaml";
import { classifyCiChanges, requiredCiJobs } from "./classify-ci-changes.js";

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

const readWorkflow = (): { readonly jobs: Readonly<Record<string, unknown>> } => {
  const parsed: unknown = YAML.parse(
    fs.readFileSync(path.join(repoRoot, ".github", "workflows", "ci.yml"), "utf8"),
  );
  if (typeof parsed !== "object" || parsed === null || !("jobs" in parsed)) {
    throw new Error("ci.yml must declare jobs");
  }
  const jobs = parsed.jobs;
  if (typeof jobs !== "object" || jobs === null) {
    throw new Error("ci.yml jobs must be a mapping");
  }
  return { jobs: Object.fromEntries(Object.entries(jobs)) };
};

describe("aggregate required verification", () => {
  it("uses the same source partitions for proposed and full verification", () => {
    const { jobs } = readWorkflow();
    const proposed = jobs["verify-pr"];
    if (typeof proposed !== "object" || proposed === null || !("strategy" in proposed)) {
      throw new Error("Proposed changes must partition the source checks.");
    }
    expect(proposed.strategy).toMatchObject({
      "fail-fast": false,
      matrix: { include: expect.any(Array) },
    });
    expect(jobs["verify-main"]).toMatchObject({ strategy: proposed.strategy });
  });

  it("one always-run aggregate job gates on every applicable check", () => {
    const workflow = readWorkflow();
    const required = workflow.jobs["required"];
    if (typeof required !== "object" || required === null) {
      throw new Error("ci.yml must define the aggregate `required` job");
    }
    const requiredJob: Partial<Record<string, unknown>> = { ...required };
    // The gate runs regardless of upstream outcomes so a skipped or failed
    // dependency can never disappear from the verdict.
    expect(requiredJob["if"]).toContain("always()");
    const needs = requiredJob["needs"];
    if (!Array.isArray(needs)) {
      throw new Error("the required job must aggregate its checks through `needs`");
    }
    // The cache warmer is optional and may fail without affecting the verdict.
    for (const name of Object.keys(workflow.jobs).filter(
      (job) => job !== "required" && job !== "warm-main-caches",
    )) {
      expect(needs).toContain(name);
    }
  });

  it("requires every published job to succeed", () => {
    const jobs = readWorkflow().jobs;
    const required = jobs["required"];
    if (
      typeof required !== "object" ||
      required === null ||
      !("steps" in required) ||
      !Array.isArray(required.steps)
    ) {
      throw new Error("Required CI must declare its aggregation step.");
    }
    const step: unknown = required.steps.find(
      (value: unknown) => typeof value === "object" && value !== null && "run" in value,
    );
    if (
      typeof step !== "object" ||
      step === null ||
      !("run" in step) ||
      typeof step.run !== "string"
    ) {
      throw new Error("Required CI must execute its aggregation script.");
    }
    const runScript = step.run;
    const directory = fs.mkdtempSync(path.join(tmpdir(), "axm-required-gate-"));
    const run = (
      requiredJobs: string,
      results: Readonly<Record<string, { readonly result: string }>>,
    ) => {
      const execution = spawnSync("bash", ["-e", "-o", "pipefail", "-c", runScript], {
        encoding: "utf8",
        env: {
          ...process.env,
          REQUIRED_JOBS: requiredJobs,
          RESULTS: JSON.stringify(results),
          GITHUB_STEP_SUMMARY: path.join(directory, "summary.md"),
        },
      });
      if (execution.error !== undefined) throw execution.error;
      return execution;
    };
    try {
      const allSuccess = Object.fromEntries(
        Object.keys(jobs)
          .filter((job) => job !== "required")
          .map((job) => [job, { result: "success" }]),
      );
      for (const result of ["success", "failure", "skipped", "missing"]) {
        const results = { ...allSuccess };
        if (result === "missing") delete results["verify-e2e"];
        else results["verify-e2e"] = { result };
        const execution = run('["classify","secrets","verify-e2e"]', results);
        expect(execution.status, `${result}\n${execution.stdout}${execution.stderr}`).toBe(
          result === "success" ? 0 : 1,
        );
      }
      const sourceJobs = requiredCiJobs(
        classifyCiChanges(["apps/cli/src/main.ts"]),
        "pull_request",
      );
      const sourceSelection = JSON.stringify(sourceJobs);
      // Skips are ordinary for optional jobs. The classifier must make both
      // the prerequisite and its downstream matrix mandatory for a source PR.
      for (const job of ["verify-pr-preflight", "verify-pr"]) {
        expect(run(sourceSelection, { ...allSuccess, [job]: { result: "skipped" } }).status).toBe(
          1,
        );
      }
      const missingPreflight = { ...allSuccess };
      delete missingPreflight["verify-pr-preflight"];
      expect(run(sourceSelection, missingPreflight).status).toBe(1);
      expect(
        run(sourceSelection, {
          ...allSuccess,
          "verify-pr-preflight": { result: "failure" },
          "verify-pr": { result: "skipped" },
        }).status,
      ).toBe(1);
      expect(run("", allSuccess).status).toBe(1);
      expect(run("not JSON", allSuccess).status).toBe(1);
      expect(run("[]", allSuccess).status).toBe(1);
      const documentationOnly = Object.fromEntries(
        Object.keys(jobs)
          .filter((job) => job !== "required")
          .map((job) => [
            job,
            {
              result: ["classify", "secrets", "documentation"].includes(job)
                ? "success"
                : "skipped",
            },
          ]),
      );
      expect(run('["classify","secrets","documentation"]', documentationOnly).status).toBe(0);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each([
    {
      name: "test failure survives a cleanup failure",
      testStatus: 17,
      forceStatus: 19,
      listedContainer: "disk43",
      expected: 17,
    },
    {
      name: "container identity mismatch refuses deletion and test execution",
      testStatus: 0,
      forceStatus: 0,
      listedContainer: "disk0",
      expected: 1,
    },
  ])("preserves APFS cleanup identity and exit status: $name", (scenario) => {
    const job = readWorkflow().jobs["binary-smoke"];
    if (typeof job !== "object" || job === null || !("steps" in job) || !Array.isArray(job.steps))
      throw new Error("Binary smoke must declare its native filesystem checks.");
    const step: unknown = job.steps.find(
      (candidate: unknown) =>
        typeof candidate === "object" &&
        candidate !== null &&
        "name" in candidate &&
        candidate.name === "Verify native lifecycle on case-sensitive APFS",
    );
    if (
      typeof step !== "object" ||
      step === null ||
      !("run" in step) ||
      typeof step.run !== "string"
    )
      throw new Error("APFS verification must execute a shell step.");
    const directory = fs.mkdtempSync(path.join(tmpdir(), "axm-apfs-cleanup-"));
    const attachPlist =
      '<?xml version="1.0"?><plist version="1.0"><dict><key>system-entities</key><array><dict><key>dev-entry</key><string>/dev/disk42</string></dict></array></dict></plist>';
    const identityMatches = scenario.listedContainer === "disk43";
    try {
      const execution = spawnSync(
        "bash",
        [
          "-e",
          "-o",
          "pipefail",
          "-c",
          `
        force_attempts=0
        sleep() {
          [[ "$1" == 2 ]] || return 33
          printf '%s\\n' "$1" >> "$RUNNER_TEMP/retry-delays"
        }
        hdiutil() {
          case "$1" in
            create) return 0 ;;
            attach)
              if [[ " $* " == *" -plist "* ]]; then
                printf '%s\\n' "$ATTACH_PLIST"
              else
                printf '/dev/disk42 Apple_APFS\\n'
              fi
              ;;
            detach)
              [[ -f "$RUNNER_TEMP/diagnostics-complete" ]] || return 28
              if [[ "$IDENTITY_MATCH" == "true" ]]; then
                [[ -f "$RUNNER_TEMP/container-deletion" ]] || return 30
              fi
              printf '%s\\n' "$*" >> "$RUNNER_TEMP/detach-calls"
              if [[ "$2" == "-force" ]]; then
                [[ "$3" == "/dev/disk42" ]] || return 21
                force_attempts=$((force_attempts + 1))
                if [[ "$force_attempts" -le "$BUSY_ATTEMPTS" ]]; then
                  return 16
                fi
                return "$FORCE_STATUS"
              fi
              [[ "$2" == "/dev/disk42" || "$2" == "$RUNNER_TEMP/axm-case-sensitive" ]] || return 22
              # A failed eject can already have removed the mount point.
              rm -rf "$RUNNER_TEMP/axm-case-sensitive"
              return "$DETACH_STATUS"
              ;;
          esac
        }
        plutil() {
          [[ "$1" == "-extract" && "$3" == "raw" ]] || return 23
          case "$2" in
            system-entities.0.dev-entry)
              printf '/dev/disk42\\n' ;;
            APFSContainerReference) printf 'disk43\\n' ;;
            Containers) printf '1\\n' ;;
            Containers.0.ContainerReference) printf '%s\\n' "$LISTED_CONTAINER" ;;
            Containers.0.PhysicalStores) printf '%s\\n' "$STORE_COUNT" ;;
            Containers.0.PhysicalStores.0.DeviceIdentifier) printf '%s\\n' "$PHYSICAL_STORE" ;;
            *) return 24 ;;
          esac
        }
        diskutil() {
          case "$*" in
            "info -plist $RUNNER_TEMP/axm-case-sensitive") printf '<plist/>\\n' ;;
            "apfs list -plist disk43") printf '<plist/>\\n' ;;
            "info /dev/disk42")
              printf '%s\\n' "$*" >> "$RUNNER_TEMP/device-diagnostics"
              return "$DEVICE_STATUS" ;;
            "apfs deleteContainer disk43")
              [[ "$IDENTITY_MATCH" == "true" ]] || return 31
              printf '%s\\n' "$*" >> "$RUNNER_TEMP/container-deletion"
              return "$CONTAINER_STATUS" ;;
            *) return 27 ;;
          esac
        }
        lsof() {
          [[ "$*" == "-nP +f -- $RUNNER_TEMP/axm-case-sensitive" ]] || return 29
          touch "$RUNNER_TEMP/diagnostics-complete"
          return "$LSOF_STATUS"
        }
        pnpm() {
          [[ "$IDENTITY_MATCH" == "true" ]] || return 32
          touch "$RUNNER_TEMP/test-executed"
          [[ "$TMPDIR" == "$RUNNER_TEMP/runtime-temp" ]] || return 25
          [[ "$AXM_NATIVE_FIXTURE_PARENT" == "$RUNNER_TEMP/axm-case-sensitive" ]] || return 26
          return "$TEST_STATUS"
        }
        ${step.run}
      `,
        ],
        {
          cwd: directory,
          encoding: "utf8",
          env: {
            ...process.env,
            RUNNER_TEMP: directory,
            TMPDIR: path.join(directory, "runtime-temp"),
            ATTACH_PLIST: attachPlist,
            TEST_STATUS: String(scenario.testStatus),
            DETACH_STATUS: "16",
            FORCE_STATUS: String(scenario.forceStatus),
            BUSY_ATTEMPTS: "0",
            DEVICE_STATUS: "0",
            LSOF_STATUS: "1",
            CONTAINER_STATUS: "0",
            PHYSICAL_STORE: "disk42s1",
            STORE_COUNT: "1",
            LISTED_CONTAINER: scenario.listedContainer,
            IDENTITY_MATCH: String(identityMatches),
          },
        },
      );
      expect(execution.status, execution.stdout + execution.stderr).toBe(scenario.expected);
      expect(fs.existsSync(path.join(directory, "test-executed"))).toBe(identityMatches);
      expect(fs.existsSync(path.join(directory, "container-deletion"))).toBe(identityMatches);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("checkout credentials", () => {
  it("persists the job token only where a workflow pushes to the repository", () => {
    const directory = path.join(repoRoot, ".github/workflows");
    const credentialed: Array<string> = [];
    for (const filename of fs.readdirSync(directory).filter((name) => name.endsWith(".yml"))) {
      const workflow: unknown = YAML.parse(fs.readFileSync(path.join(directory, filename), "utf8"));
      if (typeof workflow !== "object" || workflow === null || !("jobs" in workflow))
        throw new Error(`Missing workflow jobs: ${filename}`);
      const jobs = workflow.jobs;
      if (typeof jobs !== "object" || jobs === null)
        throw new Error(`Invalid workflow jobs: ${filename}`);
      for (const [jobName, job] of Object.entries(jobs)) {
        if (
          typeof job !== "object" ||
          job === null ||
          !("steps" in job) ||
          !Array.isArray(job.steps)
        )
          continue;
        for (const step of job.steps) {
          if (
            typeof step !== "object" ||
            step === null ||
            !("uses" in step) ||
            typeof step.uses !== "string" ||
            !step.uses.startsWith("actions/checkout@")
          )
            continue;
          const persists =
            !("with" in step) ||
            typeof step.with !== "object" ||
            step.with === null ||
            !("persist-credentials" in step.with) ||
            step.with["persist-credentials"] !== false;
          if (persists) credentialed.push(`${filename}#${jobName}`);
        }
      }
    }
    // Release preparation commits and pushes the release branch.
    expect(credentialed).toEqual(["prepare-release.yml#prepare"]);
  });
});

describe("main cache warming", () => {
  it("writes the cache only from a successful same-repository main run", () => {
    const workflow: unknown = YAML.parse(
      fs.readFileSync(path.join(repoRoot, ".github/workflows/nx-cache.yml"), "utf8"),
    );
    if (typeof workflow !== "object" || workflow === null || !("jobs" in workflow))
      throw new Error("Missing warmer jobs");
    const jobs = workflow.jobs;
    if (typeof jobs !== "object" || jobs === null || !("warm" in jobs))
      throw new Error("Missing main warmer");
    const warm = jobs.warm;
    if (
      typeof warm !== "object" ||
      warm === null ||
      !("steps" in warm) ||
      !Array.isArray(warm.steps)
    )
      throw new Error("Missing warmer steps");
    expect(warm).toHaveProperty("environment", "nx-cache-writer");
    for (const guard of [
      "github.event.workflow_run.conclusion == 'success'",
      "github.event.workflow_run.head_branch == 'main'",
      "github.event.workflow_run.head_repository.full_name == github.repository",
    ])
      expect(warm).toHaveProperty("if", expect.stringContaining(guard));
    const checkout: unknown = warm.steps.find(
      (candidate: unknown) =>
        typeof candidate === "object" &&
        candidate !== null &&
        "name" in candidate &&
        candidate.name === "Checkout verified main revision",
    );
    expect(checkout).toHaveProperty("with.persist-credentials", false);
  });
});
