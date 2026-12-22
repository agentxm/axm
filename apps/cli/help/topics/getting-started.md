# Getting started

To check the installation and workspace with a coding agent, send this prompt.

```text
Set up AXM for this project using https://axm.sh/setup.md
```

If the workspace is ready, skip to using AXM. Public installation, public
discovery and local setup work without signing in. Private extensions and
publishing have their own sign-in steps.

<!-- axm:extension-type-list -->

AXM manages skills, MCP extensions, subagents, rules, hook extensions, knowledge bundles, and packs.

<!-- /axm:extension-type-list -->

A workspace is the project or user directory where AXM manages extensions
and settings, including inline MCP connections.

## Choose the workspace

Work in the intended project, or use `-C <directory>`. If your team has already
committed `axm.json`, run `axm sync --preview` first. Review pending work before
running `axm sync`. A missing `.axm/` directory is normal until runtime state
is needed. If settings or a lockfile cannot be read, follow the reported
recovery before changing anything.

For a new project, run `axm init`. For a personal workspace, run
`axm init --scope user`. Review the proposed agents, files and capabilities.
Project detections are preselected for a project. Workstation-only detections
are suggestions there. With no agents selected, Enter cancels the final
confirmation. Answer yes explicitly to create a workspace without agents.

On first initialization, AXM writes the selected settings and lockfile and
installs the bundled AXM skill. It may add runtime and transaction entries to
`.gitignore`. It leaves Git attributes and formatter policy to the repository.
Exclude acquired `agent_extensions/` content from automatic rewrites. See
`axm help basic-usage` for the commit policy. If the host blocks an operation,
review its scope and request only the permission needed for that operation.

## Install directly or complete instruction settings

`axm install <source>` also works in a new workspace. Interactive installation
asks the initialization questions after you select what to install. Cancelling
the selection or declining the plan leaves the workspace untouched. Once
approved, the workspace remains even if the extension installation fails.
This path installs only the selected extensions.

An unattended first install can leave the project's instruction choice open.
Run `axm init` to complete it. Existing agents and extensions stay in place.
Preview `axm sync` before bringing installed Rules or Knowledge into instruction
files. Repeating `axm init` preserves a settled choice and existing membership.
Use `axm instructions enable` or `axm instructions disable` for later policy
changes.

## Preview and apply without prompts

```bash
axm init --preview --scope project --json --non-interactive
```

Check `result.status`, `result.blockedCount` and the targets in `result.steps`.
A preview can exit successfully with blockers or an unresolved agent choice.
An `already-initialized` workspace with settled settings needs no initialization.
For a new workspace, review `result.agents`, `result.agentCandidates` and
`result.scopeSupport`. Repeat `--agent <id>` for each approved agent.

For projects, specify `--instructions AGENTS.md`, a custom filename, or
`--instructions off`. Use `./off` for a file literally named off. Omission
defaults to enabled `AGENTS.md` for preview and unattended initialization.
Interactive initialization asks. With no instruction content, enabling
management records the choice and defers file creation until needed.
Review migrations and conflicts. `--yes` never authorizes replacing
unrecorded files. Omit `--instructions` for user scope.

Preview the final candidate with the chosen values.

```bash
axm init --scope project --agent claude-code --instructions AGENTS.md --preview --json --non-interactive
```

Only after approval, apply that exact plan.

```bash
axm init --scope project --agent claude-code --instructions AGENTS.md --yes --json --non-interactive
```

First unattended initialization requires `--yes`, explicit `--scope` and at
least one `--agent`. Missing approval returns `approval-required` without
writing. For an existing project with an open instruction choice, omit the
agent flags and approve just the instruction change.

Verify with `axm lint --scope project --json` and
`axm sync --scope project --preview --fail-on-change --json`. Inspect any
pending work or failures before applying a reviewed sync plan. Repeat the
checks after changes. Substitute `--scope user` throughout for user scope.

## Understand scope support

`axm init` reports the effective scope contract for every extension category and
selected agent. Each `result.scopeSupport[*].outcomes[*]` row has a stable
`status`, `reasonCode`, and human-readable `reason`:

- `supported` — AXM can operate that category at the selected scope.
- `project-only` — the surface is intentionally available only from a project
  workspace; AXM does not fall back to it during user-scope setup.
- `unsupported` — the agent or AXM integration does not provide that
  capability.
- `refused` — the agent has a native surface, but AXM has not modeled a safe
  target for the selected scope.

Skills, MCP connections, subagents, and hooks report per-agent outcomes. Rules also
report per-agent instruction-file projection alongside their workspace-owned
package outcome. Knowledge bundles and packs report workspace/container
outcomes. Preview and apply derive this matrix from the same selected agents and
scope; setup never silently reads or writes the other scope. Human output lists
only the outcomes that are not `supported`, with their reasons; the JSON matrix
carries every outcome.

Initialization previews include selected and detected candidates. For the complete catalog,
use `axm agents list --available --json`; the interactive picker still offers all
valid choices.

After setup, use `axm agents list` to inspect configured and detected coding
agents. The `Configured`, `Project`, and `Workstation` columns distinguish
membership from evidence. Machine rows use `projectDetected` and `userDetected`;
`userDetected` means workstation evidence, not user-scope AXM membership or
proof of installation. `--detected` selects either kind of evidence, including
when combined with `--available`. If you adopt another coding agent later, run `axm agents add <id>`;
use `axm agents remove <id>` when retiring one. Do not rerun `axm init` or hand-edit
`settings.agents`, because the membership commands also create or remove the
owned per-agent artifacts for installed extensions atomically.

Keep the selected scope on follow-up commands. For user scope, use `axm agents
list --scope user`, `axm sync --preview --scope user`, `axm lint --scope user`,
and `axm list --scope user`. Discovery and Git-hook setup are project-only.

## Add your first extension

Once setup is complete, install extensions in one of these ways:

```bash
axm discover --json                              # suggestions from project deps
axm install @profile/skills/<name>               # install a known registry FQN
axm skills install owner/repo                    # install from a GitHub source
```

You can run `axm discover` before setup. Review embedded Skills, publisher
recommendations and Registry evidence with `axm help package-extensions`.
Preview your choice before installing it.

## Where to go next

- `axm help basic-usage` — what each workspace file is for, what is safe to inspect, what changes state, and what must be checked in
- `axm help settings` — `axm.json` fields and user-scope differences
- `axm help workspace-state` — desired, accepted-resolution, and observed semantics
- `axm help settings-schema` — raw settings JSON Schema
- `axm help skills` — anatomy of a native managed skill on disk
- `axm <command> --help` — flags and examples for any command
- `axm help` — list every available help topic
