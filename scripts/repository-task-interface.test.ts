import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createProjectGraphAsync } from "nx/src/devkit-exports";
import { beforeAll, describe, expect, it } from "vitest";

type ResolvedTarget = {
  readonly cache?: boolean;
  readonly dependsOn?: ReadonlyArray<unknown>;
  readonly inputs?: ReadonlyArray<unknown>;
  readonly outputs?: ReadonlyArray<string>;
  readonly options?: {
    readonly command?: string | ReadonlyArray<string>;
  };
};

type ResolvedProject = {
  readonly name: string;
  readonly data: {
    readonly targets?: Readonly<Record<string, ResolvedTarget>>;
  };
};

const read = (path: string): string => readFileSync(path, "utf8");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const readObject = (path: string): Record<string, unknown> => {
  const value: unknown = JSON.parse(read(path));
  if (!isRecord(value)) throw new Error(`${path} must contain a JSON object.`);
  return value;
};

const readTargets = (path: string): Record<string, unknown> => {
  const targets = readObject(path)["targets"];
  if (!isRecord(targets)) throw new Error(`${path} must declare targets.`);
  return targets;
};

const targetCache = (targets: Record<string, unknown>, targetName: string): unknown => {
  const target = targets[targetName];
  if (!isRecord(target)) throw new Error(`Missing target ${targetName}.`);
  return target["cache"];
};

const outputPrefix = (output: string): string =>
  output.slice(0, output.indexOf("*") === -1 ? undefined : output.indexOf("*")).replace(/\/$/u, "");

const outputsOverlap = (left: string, right: string): boolean => {
  const leftPrefix = outputPrefix(left);
  const rightPrefix = outputPrefix(right);
  return (
    leftPrefix === rightPrefix ||
    leftPrefix.startsWith(`${rightPrefix}/`) ||
    rightPrefix.startsWith(`${leftPrefix}/`)
  );
};

const commandText = (command: string | ReadonlyArray<string> | undefined): string =>
  typeof command === "string" ? command : (command ?? []).join(" ");

describe("repository task interface", () => {
  let projects: ReadonlyArray<ResolvedProject> = [];

  beforeAll(async () => {
    const graph = await createProjectGraphAsync({ exitOnError: false });
    projects = Object.values(graph.nodes);
  });

  it("checks global architecture and dependency hygiene before dependency-aware verification", () => {
    const scripts = readObject("package.json")["scripts"];
    if (!isRecord(scripts)) throw new Error("package.json must declare scripts.");

    for (const [name, selection] of [
      ["verify:affected", "affected"],
      ["verify:workspace", "run-many"],
    ] as const) {
      const script = scripts[name];
      if (typeof script !== "string") throw new Error(`Missing ${name} script.`);
      const phases = script.split("&&");
      expect(phases[0]?.trim(), name).toBe(
        "pnpm exec nx run-many -t check unused-code --projects=architecture,axm --nxBail",
      );
      // The bundled-skill lint is the only gate over `skills/axm/**`. It
      // reaches the developer through the source-verification names, not only
      // the CI job, so a local `pnpm run ci` covers CI's `extension-lint` job.
      expect(phases[1], name).toContain(
        `pnpm exec nx ${selection} -t lint typecheck build test verify-source-hygiene lint-bundled-skill test:policy-coverage`,
      );
      expect(phases[1], name).not.toContain("scripts/profile-nx.ts");
      expect(script, name).not.toContain("--skip-nx-cache");
      expect(script, name).not.toContain("--excludeTaskDependencies");
      expect(script, name).not.toContain("--batch");
      expect(phases).toHaveLength(2);
    }

    const verifyPr = scripts["verify:pr"];
    if (typeof verifyPr !== "string") throw new Error("Missing verify:pr script.");
    expect(verifyPr.split("&&").map((stage) => stage.trim())).toEqual([
      "pnpm run verify:pr:preflight",
      "pnpm run verify:affected",
      "pnpm exec nx run axm:verify-artifacts",
      "pnpm run test:e2e:affected",
    ]);
    expect(scripts["verify:pr:preflight"]).toContain("pnpm exec nx run axm:audit:dependencies");
    expect(scripts["verify:pr:preflight"]).toContain("pnpm run verify:clean");
    expect(scripts["verify:pr:preflight"]).toContain("pnpm run format:check:affected");
    expect(scripts["verify:workspace"]).toContain("verify-artifacts");
    expect(scripts["verify:affected"]).not.toContain("verify-artifacts");

    const affectedE2e = scripts["test:e2e:affected"];
    if (typeof affectedE2e !== "string") {
      throw new Error("Missing test:e2e:affected script.");
    }
    expect(affectedE2e).toContain("pnpm exec nx affected -t e2e");
  });

  it("gives every root script a caller", () => {
    const scripts = readObject("package.json")["scripts"];
    if (!isRecord(scripts)) throw new Error("package.json must declare scripts.");
    const files = (directory: string, include: (path: string) => boolean): string[] =>
      readdirSync(directory, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name))
        .filter(include);
    // Workflows, composite actions, documentation, and other root scripts
    // invoke a script through pnpm; shell host adapters may name it as a word.
    const invokers = [
      ...files(".github", () => true),
      ...["docs", "devops", "contributing"].flatMap((directory) =>
        files(directory, (path) => path.endsWith(".md")),
      ),
      "README.md",
      "CONTRIBUTING.md",
    ].map(read);
    const shellAdapters = [
      ...files(".husky", (path) => !path.startsWith(join(".husky", "_"))),
      "scripts/verify-integration.sh",
    ].map(read);
    const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
    // pnpm runs lifecycle scripts itself.
    const lifecycle = new Set(["prepare"]);
    const uncalled = Object.keys(scripts).filter((name) => {
      if (lifecycle.has(name)) return false;
      const invocation = new RegExp(
        String.raw`\bpnpm(?:\s+-{1,2}\S+)*\s+(?:run\s+)?${escape(name)}(?![\w:-])`,
        "u",
      );
      const word = new RegExp(String.raw`(?<![\w:-])${escape(name)}(?![\w:-])`, "u");
      return !(
        invokers.some((source) => invocation.test(source)) ||
        shellAdapters.some((source) => word.test(source)) ||
        Object.entries(scripts).some(
          ([caller, command]) =>
            caller !== name && typeof command === "string" && invocation.test(command),
        )
      );
    });
    expect(uncalled).toEqual([]);
  });

  it("gives every cached resolved target a non-empty input contract", () => {
    const missing: string[] = [];
    for (const project of projects) {
      for (const [targetName, target] of Object.entries(project.data.targets ?? {})) {
        if (target.cache === true && (target.inputs?.length ?? 0) === 0) {
          missing.push(`${project.name}:${targetName}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("hashes host identity for cached host-selective targets", () => {
    for (const project of projects) {
      for (const [targetName, target] of Object.entries(project.data.targets ?? {})) {
        if (
          target.cache !== true ||
          !commandText(target.options?.command).includes("--host-only")
        ) {
          continue;
        }
        expect(target.inputs, `${project.name}:${targetName}`).toContain("hostPlatform");
      }
    }
  });

  it("gives each platform release asset one independently cached producer", () => {
    const targets = projects.find((project) => project.name === "cli")?.data.targets;
    const platforms = ["darwin-arm64", "darwin-x64", "linux-arm64", "linux-x64", "windows-x64"];
    const outputs: string[] = [];
    expect(targets?.["compile"]?.cache).toBe(false);
    expect(targets?.["compile"]?.outputs ?? []).toEqual([]);
    for (const platform of platforms) {
      const name = `compile-${platform}`;
      const producer = targets?.[name];
      const asset = `axm-${platform}${platform.startsWith("windows") ? ".exe" : ""}`;
      expect(producer?.cache, name).toBe(true);
      expect(producer?.dependsOn, name).toContain("build");
      expect(targets?.["compile"]?.dependsOn, name).toContain(name);
      expect(producer?.inputs, name).toContain("hostPlatform");
      expect(producer?.inputs, name).toContain("toolchain");
      expect(producer?.inputs, name).toContainEqual({
        dependentTasksOutputFiles: "**/*",
        transitive: true,
      });
      expect(commandText(producer?.options?.command), name).toContain(`--target=bun-${platform}`);
      expect(producer?.outputs, name).toEqual([`{projectRoot}/dist/bin/${asset}`]);
      for (const output of producer?.outputs ?? []) {
        for (const previous of outputs) expect(outputsOverlap(previous, output)).toBe(false);
        outputs.push(output);
      }
    }
  });

  it("keeps release preparation mutation inside the Actions-only candidate target", () => {
    // Supersedes part of the retired specification identity
    // `system/process/release-preparation-isolates-candidate-state`
    // (see `specifications/disposition-ledger.json`): Actions owns the
    // ephemeral checkout and external mutations, while these unaliased
    // targets resolve the source and generate the exact candidate.
    const scripts = readObject("package.json")["scripts"];
    if (!isRecord(scripts)) throw new Error("package.json must declare scripts.");
    const rootTargets = readTargets("project.json");
    expect(scripts["release:prepare"]).toBeUndefined();
    expect(Object.keys(rootTargets)).toContain("resolve-release-preparation-source");
    expect(Object.keys(rootTargets)).toContain("release-prepare-candidate");
    expect(
      Object.values(scripts).filter(
        (command) => typeof command === "string" && command.includes("release-prepare-candidate"),
      ),
    ).toEqual([]);
  });

  it("builds the shared release runtime before native producers start in clean checkouts", () => {
    // Reading the version also parses the bundled skill through extension-content.
    const targets = projects.find((project) => project.name === "axm")?.data.targets;
    for (const name of ["produce-preview", "record-release-binary"]) {
      expect(targets?.[name]?.dependsOn, name).toContain("^build");
    }
  });

  it("builds the shared release runtime before distribution starts", () => {
    // Distribution imports built workspace packages; it must not rely on an
    // earlier workflow step having built them.
    const targets = projects.find((project) => project.name === "axm")?.data.targets;
    expect(targets?.["distribute-release"]?.dependsOn).toContain("^build");
  });

  it("declares observations and external mutations fresh", () => {
    const rootTargets = readTargets("project.json");
    for (const targetName of [
      "bench",
      "lint-bundled-skill",
      "resolve-release-preparation-source",
      // Candidate generation mutates versioned source and must always execute
      // against the exact checked-out preparation revision.
      "release-prepare-candidate",
      "reconcile-github-release",
      "publish-bootstrap-prerelease",
      "produce-preview",
      "record-release-binary",
      "specification-verdict",
      "distribute-release",
      "produce-release-content",
      "verify-installed-package",
      "verify-artifacts",
    ]) {
      expect(targetCache(rootTargets, targetName), targetName).toBe(false);
    }

    const e2eTargets = readTargets("apps/cli-e2e/project.json");
    for (const targetName of [
      "e2e-main",
      "e2e-windows",
      "binary-smoke",
      "binary-smoke-artifact",
      "install-verification",
    ]) {
      expect(targetCache(e2eTargets, targetName), targetName).toBe(false);
    }
  });

  it("covers every file family read by cached repository-wide checks", () => {
    const targets = readTargets("project.json");
    const hygiene = targets["verify-source-hygiene"];
    if (!isRecord(hygiene)) throw new Error("Missing verify-source-hygiene target.");
    // Specifications are colocated, so the families that hold authored source
    // are the project trees plus the repository scripts; `specifications/`
    // holds only the generated catalog, the disposition ledger, and the
    // product-goal registry.
    for (const family of ["apps", "packages", "tools", "scripts"]) {
      expect(hygiene["inputs"]).toContain(`{workspaceRoot}/${family}/**/*`);
    }
    expect(hygiene["inputs"]).toContain("{workspaceRoot}/specifications/product-goals.ts");
    const catalog = targets["generate:specification-catalog"];
    if (!isRecord(catalog)) throw new Error("Missing generate:specification-catalog target.");
    for (const family of ["apps", "packages", "tools", "scripts"]) {
      expect(catalog["inputs"]).toContain(`{workspaceRoot}/${family}/**/*.spec.ts`);
    }
    expect(catalog["inputs"]).toContain("{workspaceRoot}/specifications/product-goals.ts");
  });
});
