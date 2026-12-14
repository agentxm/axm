/**
 * Workspace state and authored package writers for built-CLI examples.
 *
 * An end-to-end project observes only shipped artifacts. These writers create
 * the settings and lockfile fixtures independently of the application's test support.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import { EMPTY_LOCKFILE, LOCKFILE_NAME } from "./lockfile.js";

export interface WorkspaceStateOptions {
  readonly scope?: "project" | "user";
  readonly owner?: string;
  readonly agents?: ReadonlyArray<string>;
}

/**
 * Write an initialized workspace: settings naming the owner and configured
 * agents, and an empty lockfile. `runtimeDir` is the project root, or the
 * application `.axm` directory when writing user scope.
 */
export const writeWorkspaceState = (
  runtimeDir: string,
  options: WorkspaceStateOptions = {},
): void => {
  const scope = options.scope ?? "project";
  const projectRoot = path.basename(runtimeDir) === ".axm" ? path.dirname(runtimeDir) : runtimeDir;
  const workspaceRoot = scope === "user" ? path.join(runtimeDir, "workspace") : projectRoot;
  fs.mkdirSync(path.join(workspaceRoot, ".axm"), { recursive: true });
  fs.writeFileSync(
    path.join(workspaceRoot, "axm.json"),
    `${JSON.stringify(
      {
        agents: [...(options.agents ?? ["claude-code"])],
        ...(options.owner === undefined ? {} : { owner: options.owner }),
      },
      null,
      2,
    )}\n`,
  );
  fs.writeFileSync(path.join(workspaceRoot, LOCKFILE_NAME), EMPTY_LOCKFILE);
};

export interface AuthoredSkillFixture {
  readonly name: string;
  readonly version?: string;
  readonly description?: string;
}

/** Write a project-authored skill package under `skills/<name>`. */
export const writeAuthoredSkill = (workspaceRoot: string, fixture: AuthoredSkillFixture): void => {
  const skillDir = path.join(workspaceRoot, "skills", fixture.name);
  fs.mkdirSync(path.join(skillDir, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(skillDir, "skill.json"),
    JSON.stringify({
      owner: "@acme",
      type: "skill",
      name: fixture.name,
      version: fixture.version ?? "1.0.0",
    }),
  );
  const description = fixture.description ?? `The ${fixture.name} skill.`;
  fs.writeFileSync(
    path.join(skillDir, "src", "SKILL.md"),
    `---\nname: ${fixture.name}\ndescription: ${description}\n---\n\n# ${fixture.name}\n\n${description}\n`,
  );
};

const readObject = Schema.decodeUnknownSync(Schema.Record(Schema.String, Schema.Unknown));

/** Finish a new MCP draft as an author would, preserving workspace siblings and activation. */
export const selectAuthoredMcpRemote = (root: string, name: string): string => {
  const manifestPath = path.join(root, "mcps", name, "mcp.json");
  const settingsPath = path.join(root, "axm.json");
  const manifest = readObject(JSON.parse(fs.readFileSync(manifestPath, "utf8")));
  const settings = readObject(JSON.parse(fs.readFileSync(settingsPath, "utf8")));
  const servers = readObject(settings["mcpServers"]);
  const draft = readObject(servers[name]);
  if (
    draft["source"] !== "workspace" ||
    draft["enabled"] !== false ||
    draft["distribution"] !== undefined
  )
    throw new Error(`Expected a disabled MCP draft without a selector for ${name}`);
  const url = `https://example.test/${name}/mcp`;
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({
      ...manifest,
      server: {
        ...readObject(manifest["server"]),
        name: `com.example/${name}`,
        remotes: [{ type: "streamable-http", url }],
      },
    }),
  );
  fs.writeFileSync(
    settingsPath,
    JSON.stringify({
      ...settings,
      mcpServers: {
        ...servers,
        [name]: {
          ...draft,
          distribution: { kind: "remote", transport: "streamable-http", url },
          auth: { type: "native-oauth" },
        },
      },
    }),
  );
  return url;
};
