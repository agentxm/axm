import * as Effect from "effect/Effect";
import { VerificationFailed } from "./verification-process.js";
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
