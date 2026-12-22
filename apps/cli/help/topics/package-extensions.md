# Packages and extensions

Run `axm discover` in a consumer project, even before AXM setup. Discovery
does not activate anything. A Skill inside a dependency might be intended
only for the library's maintainers.

- **Embedded** means AXM found the content in this installed dependency.
- **Recommended** means the package declares this extension and source.
- **Official** means the AgentXM Registry confirmed a reciprocal relationship
  covering the installed release for its own Registry copy.

## Ship guidance with a library

Include a Skill at `SKILL.md`, `skills/<name>/SKILL.md`,
`dist/skills/<name>/SKILL.md` or `.agents/skills/<name>/SKILL.md`. AXM checks
these locations in direct npm-format dependencies, including those installed
by pnpm. It does not search transitive dependencies or nested examples.

To recommend one of these Skills, or point to an exact directory elsewhere,
include an entry in the library's published `package.json`.

```json
{
  "name": "widget-kit",
  "version": "3.2.0",
  "agentExtensions": [
    {
      "ref": "@acme/skills/review",
      "source": { "type": "package", "path": "skills/review" }
    }
  ]
}
```

Inspect the packed artifact to confirm the files shipped. For a bare Skill,
`review` must match the effective native name. The owner is a publisher claim
and establishes no Registry authority. A manifest-backed directory must match
the complete reference and include its native content. Only an explicit
recommendation selects a non-Skill kind during discovery.

`package` resolves from the declaring dependency. Use only `type` and `path` in
this source. Use a literal relative directory with forward slashes. A root
selection of `.` retains the entire allowed package and may be refused if it
includes nested installations or workspace metadata. A dedicated directory is
usually preferable. Other package formats can carry the declaration even when
AXM cannot open the resources. In that case the recommendation stays unresolved.

## Review and accept one choice

Run these commands in the consumer project after installing the library.

```sh
axm discover
axm discover --json
axm skills install package:npm/widget-kit//skills/review --preview
axm skills install package:npm/widget-kit//skills/review --agent codex
axm skills show review
```

The key before `//` is the dependency name in the consumer manifest. If the
project installs the library as `widgets`, use
`package:npm/widgets//skills/review`. An accepted choice lives under AXM
control. Ordinary sync keeps its accepted snapshot through library changes
and removal. Restoring a missing snapshot requires matching software identity,
release and content. Review the changes with `axm skills update review --preview`
before explicitly updating.

## Community lookup

`axm discover --community widgets` asks the AgentXM Registry for extensions
that declare support for the installed library. The Registry receives the
actual software identity and observed version and may record that identity.
Repeat the flag for more dependencies. Qualify an ambiguous key as
`--community npm:widgets`. Check whether each declaration covers this release.

Without that flag, only existing Git and Registry recommendations can trigger
remote lookups. The embedded scan sends no additional inventory. Package-local
recommendations never become Registry claims.

## Companion packages

Any extension author may declare one or more `packages` on an extension manifest (`skill.json`, `subagent.json`, `pack.json`, etc.) to signal that the extension is designed to work with those packages. Companion packages use [Package URL](https://github.com/package-url/purl-spec) identities, with an optional [VERS](https://github.com/package-url/vers-spec) range when the extension truly depends on a bounded package-version span.

Default to identity-only. The declaration usually means "this extension targets this package," not "this extension is tied to a specific release":

```jsonc
{
  "packages": [{ "purl": "pkg:npm/example-tinyflags" }],
}
```

Use `packages.versionRange` only for a real compatibility constraint. Its VERS scheme must match the purl ecosystem. Do not put `@version` on the purl; that exact pin goes stale on every package release.

## Recommended extensions

Package authors use the portable `agentExtensions` contract. Every recommendation has a qualified `ref` and may carry a self-describing `source` locator:

```jsonc
{
  "$schema": "https://axm.sh/schemas/agent-extensions.schema.json",
  "agentExtensions": [
    { "ref": "@agentxm/skills/axm", "versionRange": "^0.31.0" },
    {
      "ref": "@acme/packs/widget-kit",
      "source": {
        "type": "git",
        "url": "https://github.com/acme/widget-kit.git",
        "path": "packs/widget-kit",
        "revision": "v3.2.0",
      },
    },
  ],
}
```

A sourceless entry always means the fixed AgentXM Registry at `https://registry.agentxm.ai`. Consumer settings, including `defaultRegistry`, never redirect it. An explicit Registry source has this form:

```jsonc
{
  "ref": "@acme/skills/review",
  "source": { "type": "registry", "url": "https://registry.example.com" },
  "versionRange": ">=2.0.0 <3.0.0",
}
```

Git sources accept `url` plus optional `path` and `revision`. Path sources use `{ "type": "path", "path": "..." }` and resolve from the consumer project. `versionRange` is valid only for a sourceless or explicit Registry entry; Git and path entries select their revision through the locator.

A malformed recommendation is diagnosed and ignored without hiding valid siblings.

Default to identity-only for Registry recommendations. Add a semver `versionRange` only when the package genuinely pairs with a bounded extension release line. Avoid exact pins and `"*"`; an omitted range stays current without needless package republishing.

A recommendation can target any extension type: skill, MCP extension, subagent, rule, hook, knowledge bundle, or pack. When recommending several extensions, prefer a pack so package authors can publish one stable reference while the pack evolves.

## Emit metadata from a tagged checkout

`axm share --ecosystem npm` prints the install command and a package-native metadata snippet for every distributable authored extension at the tag currently checked out. Use any ecosystem name in the table below as the `--ecosystem` value. The command refuses an untagged checkout, invalid or repeated ecosystem choices, or an extension without a qualified manifest identity. It writes nothing.

## Official extensions

A reciprocal match outside the declared range is ineligible. When the
canonical Registry cannot be reached, Official is unknown. A private Registry
and an embedded copy cannot inherit Official from the AgentXM Registry, even
if their qualified names match.

## Ecosystem placements

Use the package format's standard custom-metadata point when it preserves the portable field. Formats that strip custom fields ship `agent-extensions.json` as package data instead.

| Package format                | Metadata location                                                                 |
| ----------------------------- | --------------------------------------------------------------------------------- |
| Cargo (Rust)                  | `package.metadata.agentExtensions` in `Cargo.toml`                                |
| CocoaPods (Swift)             | `agent-extensions.json` at the pod root, retained with `preserve_paths`           |
| Composer (PHP)                | `extra.agentExtensions` in `composer.json`                                        |
| Conda                         | `share/agent-extensions/<package>/agent-extensions.json`                          |
| Docker / OCI                  | JSON array in the `org.agentextensions.recommendations` image label               |
| Go modules                    | `agent-extensions.json` at the module root                                        |
| Hex (Elixir)                  | `agent-extensions.json` at the package root                                       |
| Maven (Java / Kotlin / Scala) | `agent-extensions.json` under `src/main/resources/META-INF/`                      |
| npm (JavaScript)              | top-level `agentExtensions` in `package.json`                                     |
| NuGet (.NET C# / F#)          | `agent-extensions.json` at the package root                                       |
| Pub (Dart)                    | top-level `agentExtensions` in `pubspec.yaml`                                     |
| PyPI (Python)                 | `agent-extensions.json` package data named by the `[agentExtensions]` entry point |
| RubyGems (Ruby)               | JSON array string in `spec.metadata["agent_extensions"]`                          |
| SwiftPM (Swift)               | `agent-extensions.json` at the package root                                       |

For working library and consumer fixtures for every format, see [agentxm/polyglot-examples](https://github.com/agentxm/polyglot-examples).

## Where to go next

- `axm help agent-extensions-schema` — raw JSON Schema for the portable contract
- `axm help packs` — bundle several extensions behind one recommendation
- `axm help skills` — skill manifest details and external source fields
- `axm help subagents` — subagent manifest details
