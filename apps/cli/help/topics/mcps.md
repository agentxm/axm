# MCP connections

AXM writes each connection to the native settings of your configured agents.
Your agent starts the local MCP server or connects to the remote service.
Choose how to supply the connection based on what you have.

- **A command or URL** — use `axm mcps add` to record an inline connection
  in `axm.json`. To change it, edit `mcpServers.<name>.connection`, review
  `axm sync --preview`, then run `axm sync`.
- **An existing agent configuration** — use `axm mcps adopt --preview` to
  review which connections AXM can manage inline. Use `axm mcps import` if
  you want to create a reusable workspace extension instead.
- **An extension** — use `axm mcps install` to install an MCP extension and
  configure a connection. Use `axm update` to update the supplying extension.

Run `axm mcps list` to see both inline and package-backed connections.
Use `axm mcps show <name>` to see where to edit one and how it appears in
your agents’ settings.

## Install a portable plugin connection

Agent Plugins 1.0 packages from local directories and Git can expose remote
connections in their root `mcp.json`. Select the upstream connection name and
optionally give it a local alias:

```sh
axm mcps install ./plugin --mcp-server context --as work-context --agent claude-code
```

Use `--preview` first. On first install, repeat `--agent` for each destination;
existing workspaces retain their configured agents. No Registry account or AXM
manifest is required. For duplicate names in a repository, select
`--mcp-server plugins/review#context` with the exact package path.

AXM retains the complete package unchanged and activates only selected
connections. When an update advances a shared package, AXM reconciles all
its connections. A missing file in that package affects every alias. See
`axm help workspace-state` for recovery. Removing a connection releases its package
only when no other connection, Pack route or retained reference needs it.

Supported portable connections declare `streamable-http` or `sse` explicitly.
AXM preserves that transport and literal URL/header values, and reports a host
as unsupported if its configuration would change those values. Portable stdio
connections are currently unsupported because their plugin working directory
and variable semantics require runtime support. Vendor-specific MCP manifest
loaders and unknown plugin runtime components are not activated. Retaining
those files does not claim runtime compatibility.

## Registry mcp.json

An authored MCP extension stores its connection definition in
`./mcps/<name>/mcp.json`. The manifest uses the
[Model Context Protocol](https://modelcontextprotocol.io) registry shape.
There is no `src/` directory. AXM keeps acquired Registry extensions under
`./agent_extensions/registry.agentxm.ai/<@owner>/mcps/<name>`.
Before distributing package-root files, read `axm help publish` for the
Registry-only archive policy and effective preview.

[`mcp.json`](https://axm.sh/schemas/mcp.schema.json)

Run `axm help mcp-schema` to print the raw JSON Schema.

The manifest's `server` field embeds a verbatim MCP registry `server.json`
[ServerDetail](https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json),
which holds the actual transports:

- **`packages`** — local transports the agent launches itself, such as an `npx`
  stdio process. Each declares its `environmentVariables`, marking secrets with
  `isSecret`.
- **`remotes`** — remote transports the agent connects to over HTTP, such as a
  `streamable-http` or `sse` URL.

```json
{
  "owner": "@acme",
  "type": "mcp-server",
  "name": "database",
  "version": "1.0.0",
  "server": {
    "name": "io.github.acme/database",
    "description": "MCP server for database operations",
    "version": "1.0.0",
    "packages": [
      {
        "registryType": "npm",
        "identifier": "@acme/database-mcp",
        "transport": { "type": "stdio" },
        "environmentVariables": [{ "name": "DATABASE_URL", "isRequired": true, "isSecret": true }]
      }
    ],
    "remotes": [{ "type": "streamable-http", "url": "https://mcp.acme.com/database" }]
  }
}
```

## Installing and managing

Connection commands accept `--scope project` (default) or `--scope user`.
Extension creation and conversion use the project workspace.

- `axm mcps install @owner/mcps/<name>` — install a Registry MCP extension
  and configure a connection.
  Use `--as <local-name>` for another connection to the same extension. Select
  one distribution with `--distribution <id>` when the manifest offers several;
  a single candidate can be selected automatically by install. Sync never
  makes a new selection.
- Bind selected inputs with `--bind environment/REGION=west` for literals or
  `--bind-env environment/API_TOKEN=API_TOKEN` for host environment references.
  Input locations are distinct; use the input identifiers reported by
  inspection. Required missing inputs, invalid choices and unknown bindings
  block settlement. AXM never prompts for secret values.
- `axm mcps add linear --command npx --arg=-y --arg=linear-mcp-server --env LINEAR_API_KEY`
  — declare an executable token, ordered arguments and a host environment reference.
  `--command` does not parse a shell command. `--cwd` resolves relative to the
  selected scope root (project root or user home); omission retains the host default.
- `axm mcps add service --url https://example.com/mcp --native-oauth` — declare
  Streamable HTTP with native authentication. SSE requires `--transport sse`;
  the URL suffix never selects transport. Use `--header NAME=VALUE` for literal
  headers or `--header-env NAME=ENV_NAME` for symbolic headers. Both split on
  the first `=`. `--connection` accepts a JSON object with literal, environment-reference, or
  template values. It excludes `--transport`, `--command`, `--url`, `--arg`,
  `--cwd`, `--env`, `--header`, and `--header-env`. `--native-oauth` can
  compose with either connection form, but excludes an Authorization header.
- `axm mcps adopt --preview` — inspect native entries, fingerprints,
  desired declarations, configured readers, planned writes and blockers.
  Apply records the selected connections inline in `axm.json` as one atomic
  change without stamping native entries. Any selected blocker
  refuses the batch; repeat `--name <entry>` to select an explicit subset.
  Unsupported native fields and literal credentials remain untouched.
- `axm mcps import <name> <extension>` — convert one named native connection
  into a workspace MCP extension, disabled unless `--enable` is supplied.
  The name must identify one connection the extension can represent losslessly.
  `--preview` describes the conversion without changing any files.
- `axm mcps update` — update the extensions that supply connections. Select by
  local name, glob or exact source (`--source @owner/mcps/<name>`). Updating an
  extension updates all connections that share it. General updates, globs and
  reinstalls exclude inline connections. If you name one explicitly, for
  example `axm mcps update linear`, AXM explains how to edit and sync it.
  That connection has no extension to update or reinstall, so the command
  succeeds without changing it.
- `axm mcps list` — show connection names, sources and any accepted resolutions.
  A shared file lists its configured readers separately from direct observations.
  List skips comparing agent settings. `axm mcps show <name> --agent <agent>`
  checks the native entry even when disabled. It reports configuration validity,
  whether the entry matches, and any steps to complete in the host. Runtime
  availability and authentication remain unverified. Inspection never executes a host, retrieves
  credentials, starts OAuth or contacts an MCP endpoint.
- `axm mcps enable <name>` / `axm mcps disable <name>` — change whether the
  connection is active while keeping its declaration.
- `axm mcps uninstall <local-name>` — remove one connection and its exact named
  entries from configured agents in the selected scope. Shared package
  content and resolution remain while another connection or Pack route
  needs them.

Authoring commands mirror the other extension types:

- `axm mcps new <name>` — create `mcps/<name>/mcp.json` and a disabled
  workspace declaration. Agent files stay unchanged. If a native registration
  already owns the name, review `axm mcps adopt --preview` or use `mcps import`.
  Replace the example server identity and add the provider's documented
  distribution under `server.remotes` or `server.packages`. In `axm.json` set
  `mcpServers.<name>.distribution` to the matching selector shown below. Add
  bindings and auth as needed. Review `axm mcps enable <name> --preview`
  before running `axm mcps enable <name>`. Publishing a finished extension
  does not require enabling it locally.
- `axm version @owner/mcps/<name> <patch|minor|major>` — bump the manifest
  version.
- `axm mcps publish @owner/mcps/<name>` — validate and upload a new version to
  the registry.

## Materialization

`axm sync` writes each active connection into the agent’s native MCP
configuration. The file and key depend on the agent.

- **Antigravity App and CLI** — project `.agents/mcp_config.json`, user
  `~/.gemini/config/mcp_config.json`, key `mcpServers`. Selecting both agents
  produces one entry.
- **Claude Code** — project `.mcp.json`, user `~/.claude.json`, key `mcpServers`.
- **Cursor** — `.cursor/mcp.json`, key `mcpServers`.
- **VS Code local extension host** — project `.vscode/mcp.json`, key `servers`;
  user scope requires an explicitly selected profile configuration.
- **Codex** — `.codex/config.toml`, key `mcp_servers`.
- **Copilot CLI** — project `.mcp.json`, user `~/.copilot/mcp-config.json`.
- **OpenCode V2** — `opencode.json`, key `mcp.servers`.
- **Pi 1.0+** — native MCP configuration; SSE is unsupported.

Run `axm agents capabilities <agent>` and `axm mcps show <name>` for the
resolved scope, profile, transport restrictions and native instructions.
Implemented configuration writers do not establish native runtime verification.
Remote development, containers and WSL are outside these local host claims.

The key and dialect vary per agent (`mcpServers`, `servers`, `mcp`,
`mcp_servers`, `context_servers`). Local transports render as `command`/`args`;
remote transports use the endpoint and header fields the agent accepts. A validated effective declaration
authorizes its named entry, including a different unmarked same-name entry.
Sync replaces a compatible entry and removes fields no longer declared. Equal
decoded values are a no-op. Other entries and settings remain untouched. Native
settings contain no injected AXM ownership metadata.

For Antigravity, AXM writes `serverUrl` for Streamable HTTP. Adoption accepts
either `url` or `serverUrl`. Supply exactly one endpoint or a local `command`.
Use an absolute `cwd` to preserve a local server's working directory on import.
Legacy SSE cannot be converted by renaming its URL field. Confirm that the
server offers Streamable HTTP before configuring a new endpoint.

If an Antigravity entry uses native options such as tool filters, timeouts or
OAuth settings, keep it under a separate name. AXM refuses to replace or
remove an entry when it cannot retain those options.

Every configured agent that supports the connection receives it.
Connections have no separate agent list. A configured agent that cannot represent the transport or secret
reference is reported as unsupported with an explicit reason. A missing required input
blocks the agent output. Neither case is silently
skipped.

Some agents share one native config file. AXM writes one entry that every
sharing agent reads. Conflicting dialect requirements block the connection
with an explicit reason. Removing or renaming a declaration,
removing an agent, or losing a Pack route retains native entries and does not
prove execution stopped. Use explicit `mcps disable` or `mcps uninstall` while
the declaration exists to withdraw its exact key from configured agents. After
intent has gone, inspect the native file and manually remove only that key.
There is no global orphan cleanup. Native files and parents remain; uninstall
refuses acquired-package deletion while retained registrations reference its
code. Projection capability and actual host connection state are separate checks.

## Settings and lockfile

`axm.json` stores local connection names under `mcpServers`. In this example,
`database` uses a Registry extension, `linear` is inline, and `service` uses a
disabled workspace extension. Only the acquired extension needs an accepted
resolution in `axm.lock`. Its `[[mcp]]` row identifies the package and declared
name. Local aliases and agent observations stay out of the lockfile.

```json
{
  "mcpServers": {
    "database": {
      "source": "@acme/mcps/database@^1.0.0",
      "distribution": {
        "kind": "package",
        "registryType": "npm",
        "identifier": "@acme/database-mcp",
        "transport": "stdio"
      },
      "bindings": [
        {
          "target": { "kind": "environment", "name": "DATABASE_URL" },
          "value": { "env": "DATABASE_URL" }
        }
      ]
    },
    "linear": {
      "connection": {
        "transport": "stdio",
        "command": "npx",
        "args": ["-y", "linear-mcp-server"],
        "env": { "LINEAR_API_KEY": { "env": "LINEAR_API_KEY" } }
      }
    },
    "service": {
      "source": "workspace",
      "enabled": false,
      "distribution": {
        "kind": "remote",
        "transport": "streamable-http",
        "url": "https://example.com/mcp"
      },
      "auth": { "type": "native-oauth" }
    }
  }
}
```

The settings key is the local connection name. Multiple names can share one
source with independent bindings and activation. Their distribution selectors
survive manifest reordering and version changes; a disappeared or ambiguous
selection blocks update. Every reachable alias is validated before the shared
source revision advances. Pack-derived members use the same connection
preferences without acquiring an independent source route.

Strings are literal, including strings spelled `${NAME}`.
`{ "env": "NAME" }` is a host environment reference;
`{ "template": ["Bearer ", { "env": "TOKEN" }] }` is bounded concatenation.
AXM never expands either using its own environment. A target that cannot
preserve the meaning is unsupported. Fixed Registry inputs cannot be overridden;
optional unset inputs are omitted and required inputs must be bound.

`enabled: false` disables the exact declared entry using a required native flag
or withdraws that entry while retaining the connection declaration. Unselected
entries remain untouched. Shared native files require agreement from all
configured applicable readers. Conflicting effective declarations and
incompatible readers block the affected write. A running host may
need reload, restart or renewed trust after any change; configuration withdrawal
does not prove disconnection, process termination or token revocation.

## Authentication and former MCP credentials

Known secrets and Authorization values require symbolic references or supported
native OAuth. The host sets protocol headers, including `Mcp-Method`,
`Mcp-Name`, `Mcp-Protocol-Version` and `Mcp-Param-*`. AXM rejects those custom
headers and secret arguments. Explicit native OAuth cannot coexist with an
Authorization header. The native host owns environment availability, login,
tokens, helpers and consent. Omitted auth retains host defaults.

After configuring a connection, use `axm mcps show <local-name>` for the next step. For
example, if the local name is `design` and sign-in is needed, run
`codex mcp login design` in Codex CLI or open `/mcp` in Claude Code and select
`design`. A matching file does not establish sign-in or tool access.

MCP operations never read, write or delete AXM's former MCP keychain entries.
Existing entries remain untouched, including on uninstall. To remove obsolete
entries, use your operating system's credential manager and select the
`axm-mcp` service; its account names are opaque connection/input digests.
Review the service identity before removal. Registry-login credentials and
native-host authentication are separate and must be retained as needed.

## Recommended packs

Name the packs your MCP extension ships with in `mcp.json` `recommendedPacks`,
using the bare pack reference — no version range:

```json
{
  "recommendedPacks": ["@acme/packs/bricks"]
}
```

When a pack lists this extension as a dependency and the extension lists that pack as
recommended, the registry marks both sides of the relationship **official**.
Keep the MCP extension self-contained. `recommendedPacks` does not install the pack
or its members. If the MCP extension requires another extension, name that sibling by
its extension identity and let the agent resolve it through its own discovery —
never by file path. See `axm help packs` for pack composition.

## Where to go next

- `axm mcps --help` — all MCP connection and extension commands
- `axm help mcp-schema` — raw `mcp.json` JSON Schema
- `axm help settings` — workspace state and `mcpServers`
- `axm help workspace-state` — observing agent configuration
- `axm help packs` — bundling MCP extensions with extension packs
