---
title: Supported Coding Agents
description: Coding agents and AI assistants supported by axm
---

# Supported Coding Agents

AXM supports a broad set of coding agents and AI assistants, including Claude
Code, Codex, Gemini CLI, Amp, Grok Build, OpenCode, GitHub Copilot CLI, Windsurf,
Cline, Continue, Roo, Goose, and more.

Support means axm can detect the agent's local configuration and install
compatible extension artifacts into the locations that agent expects.

## Commonly Used Agents

- Claude Code
- Codex
- Gemini CLI
- Amp
- Grok Build Desktop (formerly Cursor)
- Grok Build CLI
- OpenCode
- GitHub Copilot CLI

## Grok Build

Choose `cursor` for Grok Build Desktop (formerly Cursor). Its native files
stay in `.cursor/` and `~/.cursor/`. AXM keeps Desktop user skills in the
shared `~/.agents/skills/` directory.

Choose `grok-cli` for either the standard or unified Grok Build CLI. Project
files live in `.grok/`. The user directory defaults to `~/.grok/` and can be
changed with `GROK_HOME`. AXM keeps existing user skill links and recorded
subagent projections in the default directory. The unified CLI and legacy
Cursor CLI can both install `cursor-agent`, so that command alone cannot
identify the target.

For both surfaces, preview the selection before initializing a project.

```sh
axm init --scope project --agent cursor --agent grok-cli --preview
```

For an existing Desktop workspace, run `axm agents add grok-cli --preview`.
Check the plan for blocked steps. An MCP server managed for Desktop can
block the change. Shared skills and project `AGENTS.md` keep a single source.
AXM can project skills, project rules and subagents for the CLI. Configure
its user instructions, MCP servers, hooks and permissions directly in Grok
Build. Run `axm agents capabilities grok-cli --json` to check scopes and
import conditions.

## More Agents

axm's supported-agent catalog continues to expand. If your coding agent is not
supported yet,
[open an agent support request](https://github.com/agentxm/axm/issues/new/choose)
in the agentxm/axm repository and include the agent name plus links to its
extension, command, skill, subagent, or MCP configuration documentation.
