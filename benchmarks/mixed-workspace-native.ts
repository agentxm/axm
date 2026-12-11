import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";

const command = Schema.Struct({ command: Schema.String });
const hookEvent = Schema.Struct({ hooks: Schema.Array(command) });
const hookSettings = Schema.fromJsonString(
  Schema.Struct({
    hooks: Schema.optional(Schema.Struct({ PreToolUse: Schema.optional(Schema.Array(hookEvent)) })),
  }),
);
const mcpServer = Schema.Struct({ command: Schema.String, args: Schema.Array(Schema.String) });
const mcpSettings = Schema.fromJsonString(
  Schema.Struct({
    mcpServers: Schema.optional(Schema.Record(Schema.String, mcpServer)),
  }),
);

/** Native state from the configured host. Only the post-exit observer opens payload bodies. */
export function mixedNativeProjections(
  workspace: string,
  catalog: readonly { readonly fqn: string }[],
  packages: Readonly<Record<string, { readonly version: string }>>,
  canonical: ReadonlyMap<string, string>,
  inspectPayloads: boolean,
) {
  // Read the native surfaces a configured Claude workspace actually uses. Keep the
  // shared Skill output separate so a surviving link cannot disguise a missing peer.
  const nativeText = (relative: string) => {
    const file = path.join(workspace, relative);
    return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  };
  const instructions = nativeText("AGENTS.md"),
    claudeInstructions = nativeText("CLAUDE.md");
  const mcp = nativeText(".mcp.json"),
    hooks = nativeText(".claude/settings.json");
  const servers = mcp ? (Schema.decodeUnknownSync(mcpSettings)(mcp).mcpServers ?? {}) : {};
  const events = hooks
    ? (Schema.decodeUnknownSync(hookSettings)(hooks).hooks?.PreToolUse ?? [])
    : [];
  const hookCommands = events.flatMap((event) => event.hooks.map((hook) => hook.command));
  const nativeActive: Record<string, boolean> = {};
  const partialProjections: string[] = [];
  const danglingSkillLinks: string[] = [];
  for (const { fqn } of catalog) {
    const [, kind, name] = fqn.split("/");
    if (!kind || !name) throw new Error(fqn);
    if (kind === "packs") continue;
    const version = packages[fqn]?.version;
    const directory = canonical.get(fqn);
    const bodyTag = "Fixture " + fqn + " release " + version + ".";
    let seen: boolean, correct: boolean;
    if (kind === "skills" || kind === "subagents") {
      const files =
        kind === "skills"
          ? [".claude/skills", ".agents/skills"].map((dir) => path.join(dir, name, "SKILL.md"))
          : [path.join(".claude/agents", name + ".md")];
      if (kind === "skills") {
        for (const file of files) {
          const relative = path.dirname(file);
          const native = path.join(workspace, relative);
          if (
            !fs.existsSync(native) &&
            fs.lstatSync(native, { throwIfNoEntry: false })?.isSymbolicLink()
          )
            danglingSkillLinks.push(relative);
        }
      }
      seen = files.some((file) =>
        fs.existsSync(path.join(workspace, kind === "skills" ? path.dirname(file) : file)),
      );
      correct = files.every((file) =>
        inspectPayloads
          ? nativeText(file).includes(bodyTag)
          : fs.existsSync(path.join(workspace, file)),
      );
    } else if (kind === "mcps") {
      const server = servers[name];
      seen = server !== undefined;
      correct = server?.command === "npx" && server.args.includes("@acme/" + name + "@" + version);
    } else if (kind === "hooks") {
      const commands = hookCommands.filter(
        (command) => command.includes("/" + name + "/") || command.includes("\\" + name + "\\"),
      );
      seen = commands.length > 0;
      correct =
        directory !== undefined &&
        commands.some((command) => command.includes(path.join(directory, "src", "hook.sh"))) &&
        fs.existsSync(path.join(directory, "src", "hook.sh"));
    } else {
      const prefix = kind === "rules" ? "Guidance for " + name + ": " : "[" + name + "](";
      seen = instructions.includes(prefix) || claudeInstructions.includes(prefix);
      const target = directory === undefined ? undefined : path.join(directory, "src", "index.md");
      const expected =
        kind === "rules"
          ? prefix + bodyTag
          : target === undefined
            ? undefined
            : prefix + path.relative(workspace, target).split(path.sep).join("/") + ")";
      correct =
        expected !== undefined &&
        [instructions, claudeInstructions].every((text) => text.includes(expected));
      if (correct && kind === "knowledge")
        correct =
          target !== undefined &&
          fs.existsSync(target) &&
          (!inspectPayloads || fs.readFileSync(target, "utf8").includes(bodyTag));
    }
    nativeActive[fqn] = seen && correct;
    if (seen && !correct) partialProjections.push(fqn);
  }
  return { nativeActive, partialProjections, danglingSkillLinks };
}
