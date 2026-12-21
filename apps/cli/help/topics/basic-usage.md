# Basic usage

AXM is the agent extension manager for coding agents and AI assistants.

<!-- axm:extension-type-list -->

AXM manages skills, MCP extensions, subagents, rules, hook extensions, knowledge bundles, and packs.

<!-- /axm:extension-type-list -->

- One tool to manage every extension type above across every configured agent.
- Bundle compatible extension types with packs
- Package and publish your extensions to the AgentXM.ai registry
- Discover and distribute agent extensions for your platform package ecosystems, including JavaScript, Python, Rust, Java, .NET, Ruby, Go, and more

For shared definitions of extensions, their types, and the AXM and AgentXM
product surfaces, see the
[Agent Extension Glossary](https://github.com/agentxm/axm/blob/main/knowledge/agent-extension-engineering/src/glossary.md).

## How to use AXM

The best way to use AXM is just to ask your agent to do it:

- "Create a new skill to do <x>"
- "Update subagent to do <y>"
- "Disable the doomscroll skill"
- "Publish a new pack with my karate-shihan subagent and nunchuck skill"

Use `axm help` to see a list of topics on how to use AXM for your specific use case.

You will need to have an AgentXM.ai account to publish extensions to the registry or install private extensions.

### Flags and arguments

`axm update -jh`, `axm update -j -h` and `axm update --json --help` all
request JSON help. Combine short switches in a cluster. An explicit value
belongs to the last switch, so `-vj=false` enables verbose output and turns
JSON off. Use `--` before positional values that begin with a dash.

Boolean switches accept `true`, `yes`, `on`, `1`, `y` and the corresponding
`false`, `no`, `off`, `0`, `n`. Use the negated form, such as `--no-json`,
to turn a switch off. Supply each switch once. Repeating a single-value
option, including a positive and negative spelling together, is a usage
error. Help and version are actions triggered by their presence. Omit the
action when you want to run the command.

### Management boundary

AXM owns extensions and lifecycle: canonical and workspace state,
projection into configured agents, composition, installation, distribution,
activation, versioning, and removal. Creating or editing an extension can also
require a semantic authoring workflow; use AXM to resolve the canonical extension,
then edit it only when the workspace owns that authored source. Registry, Git,
and local-source extensions are immutable accepted state; use `axm fork` to create
an authored copy before customizing one. Edit the source of a generated agent file.

AXM manages MCP connections across your configured agents. You can define
a connection directly in `axm.json` or install an MCP extension that supplies
its definition. The agent runs the local MCP server or connects to the remote
service.

Command help (`axm <command> --help`) describes the installed command's syntax,
output meanings, and schema discovery route. Consult a topic with `axm help <topic>`
when you need additional explanation.

## How AXM works

Use `axm list` to see both extensions and inline MCP connections.
Use `axm update` to update extensions. For an inline connection, edit
`axm.json` and run `axm sync` to apply your changes. When an updated extension
ships a root `CHANGELOG.md`, the update names the versions with entries and the
installed file's path; read the file there for what changed.

After running `axm init`, AXM configures project desired state in
[`axm.json`](https://axm.sh/schemas/settings.schema.json) and accepted external
resolutions in `axm.lock`. Installed extensions are listed in `axm.json`,
sometimes with extended metadata. Management operations apply to every coding
agent configured in `$.agents`.

Use `axm agents list` to inspect configured and detected coding agents. Use
`axm agents add <id>` or `axm agents remove <id>` for day-2 agent changes so
AXM also creates or removes the per-agent managed artifacts for installed
extensions. `axm init` initializes an absent scope. Rerunning it never changes
existing agent membership, and only settles an instruction-file choice the
project has not recorded yet.

Extensions are typically referenced by their full name:
`<@owner>/<skills|subagents|...>/<name>`. Acquired project packages are committed
under `agent_extensions/` using their actual source host and package path, or
`_local` coordinates for local sources. Registry aliases and local extension
names do not replace the source address. Multiple selected components or native
kinds at one package root share one complete retained snapshot.
`axm.json` and authored pack manifests declare
intent; `axm.lock` records accepted immutable resolutions and the
exact materialized-tree integrity of desired external extensions. See
`axm help workspace-state` for the supported lockfile format and recovery.
Project-authored extensions live directly under type roots such as
`skills/<name>`, `rules/<name>`, and `packs/<name>`; each root can be changed by
its corresponding `*Config.dir` setting. `.axm/` is ignored project runtime
state. Agent-specific paths and render state are observed or derived; they are
not authority. User scope mirrors the same installed-state contract beneath
`~/.axm/workspace/`: `axm.json`, `axm.lock`, `agent_extensions/`, and an
inner `.axm/` runtime directory. User-scope agent outputs remain in each
agent's native user root.

### Authoring and editing extensions

Authorship derives from the exact `workspace` source in the map entry whose key
matches the extension manifest name, with matching configured owner and manifest
authority. The official `@agentxm/skills/axm` entry with `source: workspace` and
`origin: bundled` is the executable-supplied exception: it is not user-authored
and is not selected by bare `axm publish`. Commands such as `axm <type> new` and `axm
adopt <extension>` create this relationship; there is no separate authored
flag. Edit the canonical extension under its configured type root, then run `axm
sync` to refresh rendered agent artifacts.

### Publishing extensions

Use `axm publish` to publish all extensions authored in the selected workspace,
or pass explicit selectors for authored extensions. Bare, filtered, and
explicit selections never publish installed Registry, Git, or local-source
extensions. Use `axm adopt <extension>` when this workspace should own retained
canonical content, or `axm fork <source> <extension>` for a separately authored
identity.

A selected version the Registry already has, yanked included, is a successful
skip in every selection mode, decided before any preparation; local edits at
that version are not shipped, so bump it with `axm version <fqn> patch`. AXM
lints, builds, and validates every version that will upload before uploading
any of them, and one failure blocks every upload. Re-run the same command to
recover from a partial publish. Use `--backfill` only for an unpublished
version below the highest published SemVer. `axm version` only changes
workspace-sourced manifests. Run `axm help publish` for the full selection and
archive boundary.

Use `axm list` for the fast, local inventory across all extension types. It combines
accepted identity and version from the lockfile with current presence and agent
associations. Run `axm list --by-pack` to see which extensions each pack supplies.
A typed list such as `axm skills list` shows the same relationships for one type.
Use `axm list --agent codex` to see extensions found in or configured for Codex.
Repeat `--agent` to match any named agent. Combine it with `--type` to narrow the
inventory or with `--outdated` to check only matching extensions for updates.
If the table hides columns, add `--verbose` to see them at the same terminal width.

Use `axm show <name>` or a type's `show <name>` command for editing
authority, desired and accepted state, native ownership, and retention. Use
`axm show --all` for the complete local inventory, or `axm show --path <path>`
for ownership at an exact path. Requests retain missing and ambiguous selections;
uncertain ownership remains explicit. `--verbose` expands human presentation and
redacted diagnostics without changing machine result completeness.

### Assess a local selection

Use `axm check <name>` for compatibility, ownership, lint, and convergence in
one local answer. Select identities, repeated `--path` arguments, or `--all`;
do not mix selection modes. Typed forms such as `axm skills check review` use
the same checks. Required pack members and shared-output contributors appear
with their inclusion reasons.

```sh
axm check review --json
axm check --path AGENTS.md
axm check --all --checks compatibility,lint --strict
```

`--checks` selects a nonempty subset of `compatibility,ownership,lint,convergence`;
omitting it requests all four. `--strict` makes applicable warnings fail the
verdict without changing their severity. Each assessment reports its coverage
separately from its conclusion. Valid content can pass lint while missing
rendered output requires reconciliation. An unrequested check makes no claim.

Check reads the live filesystem without changing domain state, acquiring
extensions, refreshing credentials, contacting the Registry for assessment, or
executing extension code. It does not inspect staged Git content or establish
runtime health. Unknown or unreadable required evidence remains incomplete.
Exit 0 means every requested applicable assessment is complete and satisfied;
exit 1 means a completed check needs attention, including an unresolved explicit
selection. Usage and execution failures retain their normal exit meanings.

After a direct canonical edit, check again for a fresh assessment. A previous
check does not authorize a future write. Mutation commands already enforce
their own preconditions and postconditions, so check is not a mandatory step
before every AXM command. If convergence requires work, use `axm sync --preview`
to inspect the proposed reconciliation.

`axm schema <command-path>` explains an output contract offline without target
arguments, credentials, or a workspace. For example,
`axm schema publish --field 'result.execution.outcomes[].status'` explains a
specific field; `axm schema publish --json` exports the complete stdout schema.
These are optional reference tools; ordinary results give their conclusions directly.

Content
desired state does not explain is `leftover` (installed but not configured;
`axm sync` removes it), `undeclared` (authored but not declared; `axm adopt`
declares it), or `unmanaged` (native agent content).
`axm list --outdated`, `axm list --deprecated`, and `axm list --archived` check
each installed extension's recorded source and report incomplete coverage.
Combine `--deprecated --archived` to find either lifecycle status, with each
installation listed once. Lifecycle listings preserve separate `assessment.archival`
and `assessment.deprecation` metadata in JSON, including replacement guidance
when available. `--outdated` cannot be combined with either lifecycle flag.

`--outdated` includes newer releases held by your release-age policy. A held
row shows when the release becomes eligible. If another update is available
now, AXM lists it separately from the holdback. Yanked versions do not count
as available updates. An unknown row means AXM could not determine currency.
Use `axm update --preview` to see the proposed changes.

### Project and user scope

Installed-state commands accept `--scope project|user`; project is the default.
The selected scope is isolated for initialization, install, update, activation, listing,
sync, lint, agent membership, and pack lifecycle operations.
Runnable recovery suggestions retain a non-default user scope.

Authoring commands are project-workspace only: `new`, `fork`, `skills import`,
`subagents import`, adopt, demote, version, pack authoring, and publish do not
accept `--scope`. Create authored extensions in the project workspace, then
install published versions into user scope when user-level availability is
needed.

The surrounding `~/.axm/` directory is application state, not the user
workspace. A script install places the executable in `~/.axm/bin/axm` and its
ownership record in `~/.axm/install-meta.json`. Pending login may also appear
there temporarily. Update-check state uses the platform cache directory, and
AXM does not create `trust.json`.

### Enabling and disabling extensions

AXM makes it easy to enable or disable extensions on the fly.

- `axm skills disable doomscroll`
- `axm subagents enable karate-shihan`

### MCP connections

Use `axm mcps add` for a command or URL you already know. Use `axm mcps adopt`
for existing connections in an agent’s settings. Both record inline connections.
Use `axm mcps install` when you have an MCP extension. See `axm help mcps` for examples.

```bash
axm mcps add linear --command npx --arg=-y --arg=linear-mcp-server --env LINEAR_API_KEY
axm mcps add service --url https://example.com/mcp --native-oauth
axm mcps adopt --preview
axm sync
```

Use `--env NAME` or `--header-env Header=NAME` for host environment inputs.
AXM stores the reference as `{ "env": "NAME" }` in `axm.json`. A literal
`${NAME}` stays literal. For host-managed OAuth, check `axm mcps show service`
and sign in through the configured agent when prompted.

### Mutation consent

Every command declares what it can do without applying and which confirmation
it can approve in advance; a flag appears only where it has a purpose. Where a
command can assess its change without applying it, `--preview` reports the
exact candidate and writes nothing, including a candidate the command would
refuse to apply. An explicit, eligible mutation then applies without a
redundant confirmation prompt: AXM asks only when a plan carries a confirmable
semantic risk.

`--yes` (`-y`) exists on three commands, each for one documented confirmation:
`demote` approves replacing workspace authority with the externally sourced
extension, `init` approves unattended initialization with explicit scope and
agents or completes an open project instruction choice, and `login` starts a new sign-in although a valid
session exists. No other command accepts it. A preview never consumes an
approval: `--preview` with `--yes` inspects the candidate and confirms nothing.

Replacing an accepted publisher with a different one during install or update
is a trust decision approved only at an interactive prompt; no flag approves it
in advance. Named policy overrides remain independent of consent: `--yes`
never substitutes for `--accept-warnings`.

In non-interactive and JSON contexts, AXM never opens a prompt: it either
applies an eligible candidate or returns a structured `approval-required`
reason with a valid recovery — the same invocation with `--yes` where the
command accepts it, otherwise the invocation rerun without `--json` or
`--non-interactive` so the prompt can open.

## Where to go next

**Use `axm help` to see a list of topics and select the one relevant to your task.**

- `axm help getting-started` — first-time setup for a workspace that has never used AXM
- `axm help settings` — `axm.json` fields and user-scope differences
- `axm help workspace-state` — desired, accepted-resolution, and observed semantics
- `axm help settings-schema` — raw settings JSON Schema
- `axm agents list` — configured, detected, and supported coding-agent IDs
- `axm help skills` — working with skills
- `axm help subagents` — working with subagents
- `axm help rules` — instruction-file propagation and installable rule extensions
- `axm help packs` — working with packs
- `axm help publish` — authored selection, existing versions, and archive boundary
- `axm view <extension> [version|versions]` — inspect published extension metadata
- `axm help exit-codes` — process exit codes and their meaning
- `axm <command> --help` — flags and examples for any command
