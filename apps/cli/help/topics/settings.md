# Settings

Desired project AXM workspace state lives in `axm.json`. Accepted external
resolution and observed state are separate; see `axm help workspace-state`.
User scope uses the same filename at `~/.axm/workspace/axm.json`.

## Validity prerequisite

Every command that opens a project workspace requires each present project
`axm.json` and user `~/.axm/workspace/axm.json` file to be readable, valid JSON, and
valid against the settings schema before the command begins. A missing file
still means that scope has not expressed a choice.

An unreadable or invalid settings file stops the command without changing
workspace or user state. Force-like controls such as `--accept-warnings`,
and `--reinstall` do not bypass
this prerequisite. AXM does not rewrite, migrate, or degrade invalid settings;
repair or restore the reported file directly, then run the command again.

Telemetry is execution policy, not workspace state. A top-level `telemetry`
key is unrecognized and strict linting reports it. Use `AXM_TELEMETRY` or
`DO_NOT_TRACK`; see `axm help environment` for values and precedence.

## `axm.json`

[`axm.json`](https://axm.sh/schemas/settings.schema.json)

Run `axm help settings-schema` to print the raw JSON Schema.

## Direct dependency sources

From the project root, preview `axm skills install package:npm/widgets//skills/review --preview`.
After acceptance the Skill entry in `axm.json` records both the key and the
software identity. For an alias named `widgets` that resolves to `widget-kit`,
the entry is `"review": "package:npm/widgets//skills/review pkg:npm/widget-kit"`.
The space separates the locator from the unversioned Package URL. Keep the
binding when sharing settings. The exact release belongs in `axm.lock`.

The publisher uses only the directory in its package declaration. See
`axm help package-extensions` for the published files and metadata.

## Anatomy

`owner` is the default handle AXM uses when creating or resolving workspace-owned extensions.

`defaultRegistry` names the Registry source used for unqualified extension
references, `axm login` and other authentication commands, and publishing when
no explicit destination is supplied. Project settings take precedence over
user settings; when neither scope sets it, the immutable built-in `agentxm`
source at `https://registry.agentxm.ai` is used.

```jsonc
{
  "defaultRegistry": "company",
  "sources": [
    {
      "name": "company",
      "type": "registry",
      "location": "https://registry.example.com",
    },
  ],
}
```

The selected name must identify a configured Registry source. Built-in and
intrinsic source names are reserved and cannot be redefined in `sources`;
notably, a configured source cannot shadow `agentxm`, and one settings file
cannot name the same source twice. A name that no settings configure, or a
settings file that cannot be read, is an error: AXM never selects another
Registry in its place. Credentials selected for the default Registry are never
sent to another configured Registry.

A Registry `location` is an http(s) origin, such as
`https://registry.example.com`, or a `file:` URL naming a directory Registry.
It must not carry credentials, a query, a fragment, or (for http(s)) a path; a
trailing slash is not significant, so equivalent spellings name one Registry
and share its sign-in. A file Registry serves installs, discovery, publishing,
and visibility; it has no sign-in, and deprecation, yank, and archive are not
supported for it.

`--registry` on publishing, lifecycle, visibility, view, and authentication
commands names a configured source or an http(s) origin for that invocation
only.

`minimumReleaseAge` controls unattended Registry resolution wherever AXM
selects a release without an explicit version request — `axm install <source>`,
`axm sync`, every update command, activation, materialization, and `axm
demote`. It defaults to `"24h"` so brand-new versions are held until they have
aged for 24 hours; use `"0s"` to disable the holdback.

`minimumReleaseAgeExclude` declares reviewed Registry exceptions. Each entry is
an exact FQN (`@owner/skills/name`), an owner/type pattern
(`@owner/skills/*`), or an owner pattern (`@owner/*`). Project settings take
precedence over user settings, including an explicit empty array. AXM resolves
the Registry index first and matches its authoritative owner, type, and name;
the exception for an excluded pack covers its complete Registry dependency graph.

An update chooses the newest version that both satisfies the configured range
and has reached the minimum age. If a newer matching version is still too new,
AXM continues with the eligible version and reports the held release. If every
matching version is too new, a workspace-wide `axm update` leaves that target
unchanged and continues with other targets. A targeted update preserves already
accepted and usable desired state; otherwise it stops without writing.

`--ignore-release-age` is the reviewed, one-shot override. Every command the
minimum release age can block accepts it with the same meaning: take the
withheld release for this invocation only. It does not change settings, and a
declared `minimumReleaseAgeExclude` entry takes precedence over it. Attended
named installs accept the flag but already select the requested release
without the unattended gate; the members a named pack selects by range are
still held. No other flag grants this exception, and no consent
flag ever does. JSON and NDJSON results report the evaluation time,
holdbacks, dependency paths, eligibility times, and each bypass cause and
exception scope.

Choose the route that matches the decision: `--ignore-release-age` for one
reviewed release now, `minimumReleaseAgeExclude` for an identity that should
keep its exception, and `minimumReleaseAge` only to change the window itself.

`agents` lists the coding agents AXM syncs into. Use `axm agents list`,
`axm agents add <id>`, and `axm agents remove <id>` instead of hand-editing
this array; the commands also reconcile per-agent managed artifacts for
installed extensions. `sources` names registries that entries can reference.

`mcpServers` holds package-backed and inline connections as objects.
Other settings maps (`skills`, `subagents`, `rules`, `hooks`, `knowledge`,
and `packs`) accept a source string or an object with metadata such as
`enabled`.

For those other extension types, prefer the plain source string. Use the object form when you need metadata such
as `enabled: false`. A project-authored extension uses the exact intrinsic source
`workspace`; authorship combines the project `owner`, the map key, the
extension type, and the manifest at that type's authored root.
User scope does not accept user-authored `workspace` sources or
authoring-directory settings. The bundled AXM skill is a reserved internal
static package.

Set `distribute: false` on an authored extension's object-form entry to omit it
from repository discovery, bulk publication, and `axm share`. This is
distribution intent, not confidentiality: files committed to public Git remain
publicly accessible.

```jsonc
{
  "skills": {
    "code-review": "@acme/skills/code-review@^1.0.0",
    "disabled-review": { "source": "@acme/skills/disabled-review@^1.0.0", "enabled": false },
    "house-style": "workspace",
  },
}
```

Workspace instruction-file management lives at top-level `instructionFiles`:

```jsonc
{
  "instructionFiles": {
    "fileName": "AGENTS.md",
    "gitignoreAliases": true,
  },
}
```

The object enables propagation, `false` explicitly disables it, and absence
means it has not been configured. Use `axm instructions status` to inspect the
effective state and `axm instructions enable|disable` to change it.

Knowledge-wide contribution config lives under `knowledgeConfig`.

`knowledgeConfig.instructions` controls the managed `Knowledge Bundles` table in
the canonical instruction source. It defaults to enabled; persist only the
non-default `false`. This setting does not affect install, accepted resolution, enablement, or
concept discovery.

```jsonc
{
  "knowledgeConfig": {
    "instructions": false,
  },
}
```

One Knowledge entry may override only its own compact instruction-table row:

```jsonc
{
  "knowledge": {
    "platform": {
      "source": "@acme/knowledge/platform@^1.0.0",
      "instructionEntry": false,
    },
  },
}
```

Persist either explicit boolean to override the bundle manifest; omit the field
to inherit the manifest default. This per-extension realization choice does
not disable the bundle or its Concepts corpus. Edit settings, then run `axm
sync`; see `axm help knowledge` for precedence and Pack-member behavior.

Workspace publication defaults live under `publish`. An extension manifest's
`publish.visibility` takes precedence over `publish.defaultVisibility`.

```jsonc
{
  "publish": {
    "defaultVisibility": "private",
  },
}
```

`lint.rules` maps an exact rule ID to a local severity for `axm lint`:

```jsonc
{
  "lint": {
    "rules": {
      "skill/frontmatter-standard-valid": "off",
      "workspace/instructions-target-current": "warn",
    },
  },
}
```

Use `off` to suppress the rule locally, `info` for informational findings,
`warn` for warnings, or `error` for errors. Omit a rule to use its catalog
default. The spelling in settings is `warn`; emitted findings use `warning`.
Warnings succeed normally and fail with `axm lint --strict` without becoming
errors. Informational findings succeed and keep the `clean` exit category,
which means the result has no errors or warnings.

The active project or user workspace supplies its own settings. These local
overrides do not change the Registry's fixed publication requirements.

## Official AXM skill

The official `@agentxm/skills/axm` skill is opt-in workspace intent. A direct
official `skills.axm` entry or an official Pack member declares it; when neither
exists, the workspace has not selected the skill and lint reports only an
informational discovery fact for its absence.

`axm init` seeds the official skill when it creates a new workspace. Adopting
an existing `axm.json` preserves that workspace's declared skills. To opt in
later, run `axm skills install @agentxm/skills/axm --bundled`.

Each extension type has an optional authored-root setting such as
`skillsConfig.dir`, `rulesConfig.dir`, or `packsConfig.dir`. The value must be a
normalized workspace-relative directory contained by the project. Authored
roots cannot overlap reserved runtime, acquired-package, agent-projection, or
other authored roots, and direct package directories cannot be symlinks. The
defaults are `skills`, `mcps`, `subagents`, `rules`, `hooks`, `knowledge`, and
`packs`.

## MCP connections

Under `mcpServers`, use one object per local connection.

- A package-backed connection declares `source`, a stable `distribution`
  selection and optional `bindings`. Use `axm update` for external extensions.
- An inline connection declares `connection` with an explicit `stdio`,
  `streamable-http` or `sse` transport. Edit it here and run `axm sync`.
  It has no extension version or lockfile entry.

Strings are literal. `{ "env": "NAME" }` declares a symbolic host
environment reference. Source strings and flat command/URL entries are not
accepted MCP settings.

The map key is the local connection name. Multiple connections can share one
accepted source resolution while retaining independent bindings and activation.
Workspace `agents` membership applies to each connection; an entry has no
agent list of its own. Unsupported destinations remain visible in inspection.

See `axm help mcps` for canonical examples, distribution selection, input
binding, atomic import, host authentication and lifecycle behavior.

## Authoring

Let AXM edit settings for routine install, remove, enable, disable, agent, and
source changes. Hand-edit settings when reviewing generated changes, naming a
Registry endpoint, selecting `defaultRegistry`, or adjusting `lint.rules`.

AXM writes new settings files in canonical key order. When editing an existing
file, it preserves the file's key order and untouched formatting.

Workspace-authored extensions are authoritative local sources. AXM protects them
across their lifecycle:

- **Install and update cannot replace source** — update reports the extension unchanged and explicit reinstall/constraint flags do not bypass protection.
- **Enable and sync resolve locally** — AXM validates the canonical extension and never fetches the same FQN from a registry.
- **Uninstall removes owned state** — canonical source is deleted when nothing else reaches it; use disable to retain a managed extension without activating it.
- **Editing requires authority** — version and pack membership commands reject non-workspace extensions; use `axm adopt <extension>` first.

Omit `enabled` unless disabling an entry with `enabled: false`; enabled state
does not affect workspace-authored publishing.

## Where to go next

- `axm help basic-usage` — workspace file overview
- `axm help workspace-state` — reconciliation and workspace file authority
- `axm help environment` — process controls, precedence, and automation safety
- `axm agents list` — configured, detected, and supported coding-agent IDs
- `axm help skills` — working with skills
- `axm help subagents` — working with subagents
- `axm help packs` — working with packs
