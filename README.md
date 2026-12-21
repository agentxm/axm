```
  ▄▀█ ▀▄▀ █▀▄▀█
  █▀█ █ █ █ ▀ █
  Agent Extension Manager by AgentXM
```

![Status: Alpha](https://img.shields.io/badge/status-alpha-orange)
[![npm version](https://img.shields.io/npm/v/axm.sh.svg)](https://www.npmjs.com/package/axm.sh)
[![CI](https://img.shields.io/github/actions/workflow/status/agentxm/axm/ci.yml?branch=main&label=CI)](https://github.com/agentxm/axm/actions/workflows/ci.yml)
[![License: FSL-1.1-MIT](https://img.shields.io/badge/license-FSL--1.1--MIT-blue.svg)](https://github.com/agentxm/axm/blob/main/LICENSE)

# Install a skill once. Use it across coding agents.

You use Claude Code. Your teammate uses Codex. With [**AXM**](https://axm.sh), you can turn
your team's code review checklist into one skill and use it in both.

Ask your agent to find skills for your libraries, connect tools, or share
your setup. You can also use AXM directly from the terminal.
**No account required** to discover or install public extensions.

[Getting started](https://axm.sh/docs/getting-started) ·
[Supported agents](https://axm.sh/docs/reference/coding-agents) ·
[Browse extensions](https://agentxm.ai) ·
[CLI reference](https://axm.sh/docs/cli-reference)

## Try it on your next change

Open a project in your coding agent and paste this prompt. You can also
[set up AXM manually](#install-from-the-terminal).

```text
Set up AXM for this project using https://axm.sh/setup.md
```

Review the proposed setup, then ask for [the testing skill](https://github.com/agentxm/axm/tree/main/skills/testing).

> Use AXM to install `@agentxm/skills/testing`. Show me which agents will
> get the skill and wait for my approval.

Or preview the install with `axm install @agentxm/skills/testing --preview`.
If the plan looks right, run these commands in the project root.

```sh
axm install @agentxm/skills/testing
axm show testing
```

`axm show testing` tells you where each configured agent can find the skill.
Now open a change and ask your agent to review it.

> Use the testing skill to review this diff. What's the most important bug
> our current tests would miss? Show me a test that would catch it.

**Trying Cursor next?** Run `axm agents add cursor --preview` to see which
extensions will carry over. Drop `--preview` to add Cursor.

## Install from the terminal

Choose one method from the [installation guide](https://axm.sh/docs/installation).
Only npm requires Node.js.

| Method                    | Command                                      |
| ------------------------- | -------------------------------------------- |
| macOS or Linux            | `curl -fsSL https://axm.sh/install.sh \| sh` |
| Windows PowerShell        | `irm https://axm.sh/install.ps1 \| iex`      |
| Homebrew                  | `brew install agentxm/tap/axm`               |
| npm with Node.js ≥24.21.0 | `npm install -g axm.sh`                      |

AXM runs on macOS and glibc Linux (arm64 or x64) and Windows (x64).
Keep npm optional dependencies enabled. If the platform package is missing,
[reinstall the same version](https://axm.sh/setup.md) with them enabled.
The npm launcher starts the installed executable offline.

AXM collects command usage, public skill installs, and errors by default.
Set `AXM_TELEMETRY=0` before your first command to
[turn off telemetry](https://github.com/agentxm/axm/blob/main/apps/cli/help/topics/environment.md#telemetry).

- **New project** — Run `axm init` and choose the agents you use.
- **Project with `axm.json`** — Review `axm sync --preview` before running `axm sync`.
- **Personal setup** — Run `axm init --scope user` and keep using `--scope user` for that workspace.

## Find extensions for your project

Run `axm discover` to see public recommendations based on your project's
dependencies, or ask your agent for help choosing.

> Find extensions for the libraries we use. Which would help with the
> upgrade we're planning? Explain your picks before installing anything.

You can also [install from Git, a local folder, or a URL](https://axm.sh/docs/reference/extension-sources).
Run `axm agents list --available` to see the agent catalog for your version.
Support varies by agent and extension type.

## What you can manage

<!-- axm:extension-types-table -->

| Type                | What it is                                                                 | Governing standard                                                                                          |
| ------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Skills**          | Package reusable agent skills with SKILL.md metadata and instructions.     | [Agent Skills](https://agentskills.io)                                                                      |
| **MCP Extensions**  | Supply Model Context Protocol connection definitions for agents.           | [Model Context Protocol](https://modelcontextprotocol.io)                                                   |
| **Subagents**       | Install specialized agent profiles into an agent's native subagent system. | —                                                                                                           |
| **Rules**           | Distribute reusable rules that AXM injects into agent instruction files.   | [AGENTS.md](https://agents.md)                                                                              |
| **Hook extensions** | Install lifecycle hook extensions into an agent's native hook system.      | —                                                                                                           |
| **Knowledge**       | Package portable Open Knowledge Format concept bundles.                    | [Open Knowledge Format 0.2](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md) |

<!-- /axm:extension-types-table -->

**Packs** let you install several extensions together.
[Agent Extension Engineering](https://github.com/agentxm/axm/tree/main/packs/agent-extension-engineering)
pairs a skill with a knowledge bundle to help you design and improve your own extensions.

```sh
axm install @agentxm/packs/agent-extension-engineering
axm list --by-pack
```

## Share your setup

AXM records your choices in `axm.json` and locks the versions in `axm.lock`.
Commit both files and the downloaded extensions in `agent_extensions/`. Exclude
that directory from formatters and keep `.axm/` local. After cloning, teammates
can review `axm sync --preview` and run `axm sync` to get the same setup.

To reuse your team's checklist across projects, ask your agent to make a skill.

> Turn our pull request checklist into a skill called review-changes.
> Try it on this diff and show me which items it flagged.

Or [create a skill](https://axm.sh/docs/create-a-skill) in the terminal.
Replace `@example` with your handle.

```sh
axm skills new review-changes --owner @example
# Write your checklist in skills/review-changes/src/SKILL.md
axm lint
```

Sign in with `axm login` to publish extensions or install private ones.
Run `axm skills publish review-changes --preview` to check what you'd
[publish](https://axm.sh/docs/publishing), or [build a pack](https://axm.sh/docs/build-an-extension-pack)
to share related skills, rules, and tools.

## Learn more

- [AXM system specification](https://github.com/agentxm/axm/blob/main/specification/axm.system.spec-report.md)
- [Manage extensions](https://axm.sh/docs/manage-agent-extensions) · [Workspace files](https://axm.sh/docs/reference/workspaces) · [Synchronization](https://axm.sh/docs/reference/synchronization)
- [Sign in](https://axm.sh/docs/cli-reference/login) · [Credentials and macOS Keychain](https://github.com/agentxm/axm/blob/main/apps/cli/help/topics/environment.md#registry-credentials) · [Publish from GitHub Actions](https://github.com/agentxm/axm/blob/main/apps/cli/help/topics/environment.md#publishing-from-github-actions)
- [Contribute](https://github.com/agentxm/axm/blob/main/CONTRIBUTING.md) · [Release notes](https://github.com/agentxm/axm/releases) · [Report an issue](https://github.com/agentxm/axm/issues/new/choose)

AXM is in early alpha. Commands and formats may change. Run `axm help` or
`axm <command> --help` for your installed version.

For JavaScript and TypeScript, the experimental `axm.sh/runtime` export provides
the [machine output](https://github.com/agentxm/axm/blob/main/apps/cli/help/topics/machine-output.md)
schema and a function to identify the document kind.

## License

[FSL-1.1-MIT](https://github.com/agentxm/axm/blob/main/LICENSE) © 2025–2026 AgentXM, Inc.
Each version converts to the MIT license after two years.

Extensions under `skills/`, `packs/`, and `knowledge/` carry the license
declared in each extension manifest. The `agent-extension-engineering` skill and
pack are MIT, its knowledge bundle is CC-BY-4.0, and the `seq-search-and-query`
skill is Apache-2.0.
