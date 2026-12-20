/**
 * One inferred source of project metadata for every repository check that
 * asks "which projects exist, which project owns this file, and where does
 * that project keep its source": specification discovery, the catalog, the
 * verdict, selection, and source hygiene.
 *
 * The live workspace is the Nx project graph plus its project file map, so a
 * project exists because its `project.json` exists and a file belongs to the
 * nearest project root above it — the same answer Nx gives lint and caching.
 * A Git ref is read the same way from `git ls-tree`, so both sides of a
 * verdict resolve ownership identically regardless of layout. Nothing here is
 * a hand-maintained inventory of packages, areas, or directories.
 */

import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as ChildProcess from "effect/process/ChildProcess";
import { VerificationFailed, runVerificationCommand } from "./verification-process.js";
import * as fs from "node:fs";
import * as path from "node:path";

import {
  createProjectFileMapUsingProjectGraph,
  createProjectGraphAsync,
  workspaceRoot as nxWorkspaceRoot,
  type ProjectGraph,
  type TargetConfiguration,
} from "@nx/devkit";

import { inferDomainTag } from "./placement-tags-plugin.js";
import {
  digestSpecificationSource,
  parseExecutionBindingFile,
  parseSpecificationFile,
  type CatalogExecutionBinding,
  type CatalogIssue,
  type SpecificationSource,
} from "./specification-catalog-lib.js";

export interface WorkspaceProject {
  readonly name: string;
  /** Repository-relative root with forward slashes; `""` for the workspace-root project. */
  readonly root: string;
  /** Repository-relative source root; defaults to `<root>/src`. */
  readonly sourceRoot: string;
  readonly tags: readonly string[];
  readonly targets: Readonly<Record<string, TargetConfiguration>>;
}

export interface Workspace {
  /** Identifies the snapshot in diagnostics: `working tree` or a Git ref. */
  readonly describe: string;
  /** Absolute repository root the snapshot was taken from. */
  readonly root: string;
  readonly projects: readonly WorkspaceProject[];
  /** The nearest project whose root contains the file, if any. */
  readonly ownerOf: (filePath: string) => WorkspaceProject | undefined;
  /** Every file the project owns, repository-relative and sorted. */
  readonly filesOf: (project: string | WorkspaceProject) => readonly string[];
  /** Reads one repository-relative file from the snapshot. */
  readonly read: (filePath: string) => string;
}

interface WorkspaceSeed {
  readonly describe: string;
  readonly root: string;
  readonly projects: readonly WorkspaceProject[];
  readonly files: readonly string[];
  readonly read: (filePath: string) => string;
}

const PROJECT_FILE = "project.json";

const isProjectFile = (filePath: string): boolean =>
  filePath === PROJECT_FILE || filePath.endsWith(`/${PROJECT_FILE}`);

const isFixturePath = (filePath: string): boolean => filePath.split("/").includes("__fixtures__");

export const isSpecificationPath = (filePath: string): boolean =>
  filePath.endsWith(".spec.ts") && !isFixturePath(filePath);

const normalize = (filePath: string): string => filePath.replaceAll("\\", "/");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isUnder = (filePath: string, directory: string): boolean =>
  directory === "" || filePath === directory || filePath.startsWith(`${directory}/`);

/** The `domain:*` tag placement implies, or none when the root is not a classified placement. */
const placementDomain = (root: string): string | undefined => {
  try {
    return inferDomainTag(root);
  } catch {
    return undefined;
  }
};

const projectFromDeclaration = (projectFile: string, declaration: string): WorkspaceProject => {
  const parsed: unknown = JSON.parse(declaration);
  const record = isRecord(parsed) ? parsed : {};
  const root = projectFile === PROJECT_FILE ? "" : projectFile.slice(0, -(PROJECT_FILE.length + 1));
  const name = record["name"];
  const sourceRoot = record["sourceRoot"];
  const authoredTags = Array.isArray(record["tags"])
    ? record["tags"].filter((tag): tag is string => typeof tag === "string")
    : [];
  const inferred = placementDomain(root);
  const targets = isRecord(record["targets"]) ? record["targets"] : {};
  return {
    name: typeof name === "string" ? name : root.slice(root.lastIndexOf("/") + 1),
    root,
    sourceRoot:
      typeof sourceRoot === "string" ? normalize(sourceRoot) : root === "" ? "src" : `${root}/src`,
    tags: inferred === undefined ? authoredTags : [...authoredTags, inferred],
    targets: Object.fromEntries(
      Object.entries(targets).filter((entry): entry is [string, TargetConfiguration] =>
        isRecord(entry[1]),
      ),
    ),
  };
};

/** Builds a workspace from explicit projects and files; ownership is the nearest project root. */
const makeWorkspace = (seed: WorkspaceSeed): Workspace => {
  const projects = [...seed.projects].sort((left, right) => left.root.localeCompare(right.root));
  const byName = new Map(projects.map((project) => [project.name, project]));
  const ownerOf = (filePath: string): WorkspaceProject | undefined => {
    const normalized = normalize(filePath);
    let owner: WorkspaceProject | undefined;
    for (const project of projects) {
      if (
        isUnder(normalized, project.root) &&
        (owner === undefined || project.root.length > owner.root.length)
      ) {
        owner = project;
      }
    }
    return owner;
  };
  const filesByOwner = new Map<string, string[]>();
  for (const file of [...new Set(seed.files.map(normalize))].sort()) {
    const owner = ownerOf(file);
    if (owner === undefined) continue;
    const files = filesByOwner.get(owner.name) ?? [];
    files.push(file);
    filesByOwner.set(owner.name, files);
  }
  return {
    describe: seed.describe,
    root: seed.root,
    projects,
    ownerOf,
    filesOf: (project) => {
      const name = typeof project === "string" ? project : project.name;
      if (!byName.has(name)) throw new Error(`Unknown project ${name} in ${seed.describe}.`);
      return filesByOwner.get(name) ?? [];
    },
    read: seed.read,
  };
};

const workspaceFromGraph = async (graph: ProjectGraph, root: string): Promise<Workspace> => {
  const fileMap = await createProjectFileMapUsingProjectGraph(graph);
  const projects = Object.values(graph.nodes).map((node): WorkspaceProject => ({
    name: node.name,
    root: normalize(node.data.root),
    sourceRoot:
      node.data.sourceRoot === undefined
        ? node.data.root === "."
          ? "src"
          : `${normalize(node.data.root)}/src`
        : normalize(node.data.sourceRoot),
    tags: node.data.tags ?? [],
    targets: node.data.targets ?? {},
  }));
  return makeWorkspace({
    describe: "working tree",
    root,
    projects: projects.map((project) =>
      project.root === "." ? { ...project, root: "" } : project,
    ),
    files: Object.values(fileMap).flatMap((files) => files.map((file) => file.file)),
    read: (filePath) => fs.readFileSync(path.join(root, filePath), "utf8"),
  });
};

/** Capture one graph and file map per verification. Nx may consult its daemon. */
export const readWorkspace = Effect.tryPromise({
  try: async () =>
    workspaceFromGraph(await createProjectGraphAsync({ exitOnError: false }), nxWorkspaceRoot),
  catch: (cause) => new VerificationFailed({ detail: "Cannot read the Nx workspace.", cause }),
});

const SKIPPED_DIRECTORIES: ReadonlySet<string> = new Set(["node_modules", "dist", "out-tsc"]);

const walk = (root: string, directory: string, results: string[]): void => {
  for (const entry of fs.readdirSync(path.join(root, directory), { withFileTypes: true })) {
    if (entry.name.startsWith(".") || SKIPPED_DIRECTORIES.has(entry.name)) continue;
    const relative = directory === "" ? entry.name : `${directory}/${entry.name}`;
    if (entry.isDirectory()) walk(root, relative, results);
    else results.push(relative);
  }
};

/**
 * A directory tree read directly from disk, for fixtures that are not Nx
 * workspaces. Tags carry the authored `project.json` tags plus the domain
 * placement implies; no plugin runs.
 */
export const workspaceFromProjectFiles = (root: string): Workspace => {
  const files: string[] = [];
  walk(root, "", files);
  const read = (filePath: string): string => fs.readFileSync(path.join(root, filePath), "utf8");
  return makeWorkspace({
    describe: root,
    root,
    projects: files.filter(isProjectFile).map((file) => projectFromDeclaration(file, read(file))),
    files,
    read,
  });
};

/**
 * A committed snapshot: the tracked tree at `ref`, with each file owned by
 * the nearest `project.json` in that same tree. This is how the verdict
 * reads its base side, so a specification keeps its identity across a move
 * or a layout change.
 *
 * The snapshot holds what discovery reads from accepted history: every
 * project declaration and every specification source, loaded by one
 * `git cat-file --batch` process. `read` rejects any other path instead of
 * starting a process behind a synchronous call.
 */
export const gitRefWorkspace = Effect.fnUntraced(function* (
  ref: string,
  repoRoot: string = nxWorkspaceRoot,
) {
  const git = (args: readonly string[], input?: string) =>
    runVerificationCommand(
      ChildProcess.make("git", args, {
        cwd: repoRoot,
        ...(input === undefined ? {} : { stdin: Stream.make(new TextEncoder().encode(input)) }),
      }),
    );
  const files = (yield* git(["ls-tree", "-r", "--name-only", ref])).stdout
    .split("\n")
    .filter(Boolean);
  const projectFiles = files.filter(isProjectFile);
  const loaded = [...projectFiles, ...files.filter(isSpecificationPath)];
  const { stdoutBytes } = yield* git(
    ["cat-file", "--batch"],
    loaded.map((file) => `${ref}:${file}\n`).join(""),
  );
  // One `<oid> blob <size>` line, the object's bytes, and a newline per request, in order.
  const contents = new Map<string, string>();
  let offset = 0;
  for (const file of loaded) {
    const headerEnd = stdoutBytes.indexOf("\n", offset);
    const header = stdoutBytes.toString("utf8", offset, Math.max(headerEnd, offset)).split(" ");
    const end = headerEnd + 1 + Number(header[2]);
    if (headerEnd < 0 || header[1] !== "blob" || !(end < stdoutBytes.length))
      return yield* new VerificationFailed({ detail: `Cannot read ${file} at ${ref}.` });
    contents.set(file, new TextDecoder().decode(stdoutBytes.subarray(headerEnd + 1, end)));
    offset = end + 1;
  }
  const read = (filePath: string): string => {
    const content = contents.get(normalize(filePath));
    if (content === undefined)
      throw new Error(`${filePath} is not a project declaration or specification in ${ref}.`);
    return content;
  };
  return yield* Effect.try({
    try: () =>
      makeWorkspace({
        describe: ref,
        root: repoRoot,
        projects: projectFiles.map((file) => projectFromDeclaration(file, read(file))),
        files,
        read,
      }),
    catch: (cause) =>
      new VerificationFailed({ detail: `Cannot read the projects declared at ${ref}.`, cause }),
  });
});

const hasTag = (project: WorkspaceProject, tag: string): boolean => project.tags.includes(tag);
const hasDomain = (project: WorkspaceProject): boolean =>
  project.tags.some((tag) => tag.startsWith("domain:"));

/**
 * Projects that ship runtime code: every domain-classified library and the
 * application. End-to-end and tooling projects observe shipped artifacts and
 * own no production source.
 */
export const productionProjects = (workspace: Workspace): readonly WorkspaceProject[] =>
  workspace.projects.filter((project) => hasDomain(project) || hasTag(project, "role:application"));

/** Projects that bind boundary executions to requirement identities. */
const discoverExecutionBindingProjects = (workspace: Workspace): readonly WorkspaceProject[] =>
  workspace.projects.filter((project) => hasTag(project, "role:e2e"));

/**
 * Whether a project may own specification files. Production projects own
 * the requirements their source realizes; an end-to-end project owns the
 * boundary specifications bound beside its executions; the repository root
 * project owns the repository-wide obligations no product package realizes
 * (privacy of public artifacts, the published-contract boundary, the release
 * process), whose authored source is the automation under `scripts/`. Other
 * tooling projects verify the product and do not state requirements.
 */
const isSanctionedSpecificationOwner = (project: WorkspaceProject): boolean =>
  hasDomain(project) ||
  hasTag(project, "role:application") ||
  hasTag(project, "role:e2e") ||
  hasTag(project, "scope:root");

/** Whether a specification sits where its owner keeps authored source. */
const isAuthoredSpecificationPlacement = (project: WorkspaceProject, filePath: string): boolean =>
  isUnder(filePath, project.sourceRoot);

export interface SpecificationDiscovery {
  readonly specifications: readonly SpecificationSource[];
  readonly issues: readonly CatalogIssue[];
}

/**
 * Every tracked `*.spec.ts` in every project, parsed statically. Rejected
 * with an issue: a file no project owns, an owner that may not state
 * requirements, a file outside its owner's authored source, and a second
 * file for an identity already discovered (the first, in path order, stays).
 */
export const discoverSpecifications = (workspace: Workspace): SpecificationDiscovery => {
  const issues: CatalogIssue[] = [];
  const specifications: SpecificationSource[] = [];
  const seen = new Map<string, string>();
  const candidates = workspace.projects
    .flatMap((project) =>
      workspace
        .filesOf(project)
        .filter(isSpecificationPath)
        .map((file) => ({ project, file })),
    )
    .sort((left, right) => left.file.localeCompare(right.file));
  for (const { project, file } of candidates) {
    if (!isSanctionedSpecificationOwner(project)) {
      issues.push({
        severity: "error",
        source: file,
        message: `owner project \`${project.name}\` (${project.tags.filter((tag) => tag.startsWith("role:")).join(", ") || "no role"}) may not own specifications; only production, application, end-to-end, and the repository root project state requirements`,
      });
      continue;
    }
    if (!isAuthoredSpecificationPlacement(project, file)) {
      issues.push({
        severity: "error",
        source: file,
        message: `specification lives outside its owner's authored source (\`${project.sourceRoot}/\`)`,
      });
      continue;
    }
    const content = workspace.read(file);
    const parsed = parseSpecificationFile(content, file);
    issues.push(...parsed.issues);
    if (parsed.specification === undefined) continue;
    const identity = parsed.specification.metadata.requirement;
    const first = seen.get(identity);
    if (first !== undefined) {
      issues.push({
        severity: "error",
        source: file,
        message: `duplicate requirement identity \`${identity}\` (also declared in ${first}); exactly one canonical specification file per identity`,
      });
      continue;
    }
    seen.set(identity, file);
    specifications.push(
      digestSpecificationSource({ ...parsed.specification, owner: project.name }, content),
    );
  }
  return { specifications, issues };
};

export interface ExecutionBindingDiscovery {
  readonly bindings: readonly CatalogExecutionBinding[];
  readonly issues: readonly CatalogIssue[];
}

/** Every execution binding declared in an end-to-end project's TypeScript files. */
export const discoverExecutionBindings = (workspace: Workspace): ExecutionBindingDiscovery => {
  const issues: CatalogIssue[] = [];
  const bindings: CatalogExecutionBinding[] = [];
  for (const project of discoverExecutionBindingProjects(workspace)) {
    for (const file of workspace.filesOf(project)) {
      if (!file.endsWith(".ts") || isFixturePath(file)) continue;
      const parsed = parseExecutionBindingFile(workspace.read(file), file);
      issues.push(...parsed.issues);
      if (parsed.binding !== undefined) bindings.push(parsed.binding);
    }
  }
  return { bindings, issues };
};
