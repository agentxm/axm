# Workspace state

AXM separates three state families:

- **Desired** — project `axm.json` and workspace-authored pack manifests say
  what the workspace wants.
- **Accepted resolution** — project `axm.lock` records the exact immutable
  identity and source accepted for each desired external extension, plus
  the digests AXM uses to check its managed outputs.
- **Observed** — canonical extensions, managed agent artifacts and instruction
  regions, and native config say what actually exists.

When you accept an embedded extension, AXM retains its directory in the
project. Check in both `axm.json` and `axm.lock`. On another checkout, install
the software dependencies with your own tooling before running `axm sync`.
A missing retained copy requires the exact accepted software identity, release
and tree. Restore a missing lock from source control. An installed software
upgrade alone leaves the accepted content unchanged.

Use `axm skills update review --preview` to compare releases and bytes, then
omit `--preview` to accept a reviewed change. Changing the software identity
requires explicit source replacement. A Pack selecting a sibling component
uses its declared kind and name under the package root, for example
`skills/review`. The component manifest must satisfy the Pack's constraint.

Settings declare roots and activation. Authored Pack manifests and acquired
Packs' accepted dependency declarations determine their members. A lock row
never declares a root by itself. Canonical extensions and agent-native outputs
never reconstruct missing settings or lock authority.

`axm sync` reconciles desired, accepted, and observed state. Use `axm sync
<extension>` for one root and its required pack members, or `axm sync --type <type>`
to limit reconciliation by directly materialized extension type. Pack is
intentionally absent from `--type` because it coordinates member extensions
instead of materializing directly; pass the pack's fully qualified
`<extension>` to sync that pack and its complete member closure. A selection
that includes a Rule or Knowledge bundle also reconciles the shared instruction
region those bundles contribute to, regenerating the whole region from every
contributor; while another contributor lacks accepted state, that region stays
blocked and unchanged. Run `axm sync
--preview` to inspect the same semantic candidate that apply will execute. In CI, run `axm sync
--preview --fail-on-change`; it exits 1 with the complete preview plan and
`divergence: true` in the `previewed` result when that candidate contains
changes and exits 0 when the workspace is already converged. Both preview forms are read-only. See `axm help git-hooks` to check or reconcile agent-visible files after a branch switch, pull, or rebase.

## Export an accepted-resolution inventory

```bash
axm lock export --format cyclonedx > extensions.cdx.json
```

Add `--scope user` to export the user lock. The command emits CycloneDX 1.6
JSON directly to stdout, including with `--json`. It reads one strict lock
snapshot without resolving packages, reading installed manifests, or contacting
a Registry. It requires an existing valid lock; it never repairs one.

The inventory preserves exact source identities, recorded archive integrity,
selected components, and unambiguous accepted Pack relationships. Its coverage
is explicitly incomplete. It does not inventory running agents, host runtimes,
nested npm or pip dependencies, or remote MCP implementations. Unknown licenses
remain unknown. Projection bookkeeping and local aliases do not change its
package identity. Credential-bearing URLs are refused. Absolute local locations
use distinct document-local identifiers with an explicit redaction notice;
private package names remain visible in this locally produced document.

## Review external execution changes

When AXM makes new or changed external Hooks or package-backed MCP connections
available, review the candidate's extension identity, affected agents, execution or remote
destination, and symbolic input references. Interactive apply asks for
acceptance; unattended apply requires `--accept-execution-changes`. Generic
`--yes` and warning acceptance do not grant it. The flag applies to this
invocation and does not bypass separate publisher approval or content checks.

Restoring a missing registration requires review even when its package was
already locked. Unchanged present registrations and pure removal do not.
Registry content must still be currently eligible before acquisition or new
exposure, including when AXM can reuse local bytes. Access is checked again
after confirmation. Offline inspection, export, genuine no-op reconciliation,
and pure withdrawal remain available.

AXM verifies packaged content and manages registrations. Host permissions,
externally resolved executables, and remote service behavior remain separate.
The inventory, checksums, and Registry publisher bindings are not independent
build provenance or a safety certification. First acquisition trusts the
Registry's identity and bytes; AXM does not require or verify release signatures
or build attestations. Unsigned or unattested releases can therefore pass these
checks. Registry changes after the final check can race apply; this is not
continuous revocation of running agents.

## Managed regions and projection currency

AXM writes a region inside a human-authored file only where it must share that
file: the Rules and Knowledge regions of the instruction file your settings
plan, and the instruction-alias region of `.gitignore`. A region is delimited by
name-only fences in the file's own comment syntax:

```markdown
<!-- axm:rules -->

…generated body…
<!-- /axm:rules -->
```

```gitignore
# axm:instruction-aliases
CLAUDE.md
# /axm:instruction-aliases
```

The names are `rules`, `knowledge`, and `instruction-aliases`. A fence carries
no version, owner, source, or digest, and AXM replaces the whole body. In
Markdown, a fence is a whole line starting at column 0, and a fence shown inside
a fenced code block is not one. AXM writes a region only in the planned
instruction target; a same-named fence in any other file is yours. Duplicate,
nested, interleaved, or unpaired fences block the write and name the file and
region. An `axm:` fence with another name is left untouched and reported by lint
as information. Whole-file outputs, such as Subagent files and instruction
copies, carry no marker at all.

Native MCP and Hook configuration instead uses validated effective
declarations: see `axm help mcps` and `axm help hooks`. These entries require no
ownership properties or fences; absence from desired state retains their native
configuration.

The lockfile's `projections` section records, per managed file, a generation
digest of the inputs (`gen`) and a digest of the bytes AXM last wrote
(`output`). Sync compares only `gen`: a formatter or editor rewriting a current
region or file is not drift, and sync does not rewrite it. When an input
changes, sync replaces the unit, and `axm sync --preview` marks a replaced unit
"modified since last write" when its bytes differ from `output`. The rows never
grant ownership; they are deletion evidence. A recorded file AXM would delete is
deleted only while its bytes still match what AXM wrote or would write; an
edited one is kept and reported.

Two flags override these guards on the commands that can hit them:

- `--replace-unrecorded` replaces an existing whole file at a planned path that
  AXM has no record of writing and whose bytes differ from the render. Without
  it, the command refuses and names the flag. An identical file is recorded
  without a write.
- `--discard-modified` deletes a recorded whole file that was edited since AXM
  last wrote it. A file AXM never recorded is kept even with this flag.

Neither flag is implied by `--yes`.

Machine previews expose an `owner` for every managed-region unit, derived from
the desired graph, so callers can distinguish unit identity from extension
provenance.

**Merge conflicts.** When `axm.lock` or a projected file conflicts, take
either side and run `axm sync`. A stale row can only make sync rewrite a unit
once or keep a file it would otherwise delete.

**Deleting the lockfile** drops the rows. The next sync records identical whole
files without writing them, refuses differing ones until you pass
`--replace-unrecorded`, and rewrites each region once.

It also drops the accepted resolutions. `axm sync --preview` then `axm sync`
re-accept desired intent afresh into a new `axm.lock`; this is new resolution,
so external versions may differ from the deleted file. First preserve acquired
content lacking current ownership proof outside prospective install
destinations; AXM will not infer ownership from those files or overwrite them.
Each re-accepted extension is selected within its effective constraint: a
direct pin on a Pack member holds when every Pack that requires the member
admits it. When no version satisfies the pin and every requiring Pack range,
the preview and the apply block that member and those Packs, naming every
contributor, and accept nothing for them; independent extensions still
converge. Change the pin in `axm.json` and preview again. A workspace
containing only workspace-authored content may correctly finish without a
lockfile.

**Generated files in review.** AXM does not write `.gitattributes`. To collapse
projected files in GitHub diffs, add your own entries, for example
`AGENTS.md linguist-generated` or `.claude/agents/*.md linguist-generated`.

`axm lint` reports `workspace/managed-file-unowned` when an artifact in a
configured agent directory is neither a declared output at its planned path
nor a managed symlink. `workspace/projection-modified` reports a projected file
or region whose bytes differ from what AXM last wrote, and names `axm fork` for
an acquired source or the authored source to edit; the next input change
replaces those edits. Inspect and preserve unfamiliar content; AXM does not claim or
delete it automatically. A valid authored extension in its authoring folder is
authored source, not an unowned artifact.

`axm lint` also warns about content desired state does not explain:
`workspace/installed-but-not-configured` for an installed package in the
install root that no desired route reaches, `workspace/authored-extension-declared`
for a valid authored extension in a standard authoring folder that `axm.json`
does not declare, and `workspace/install-root-entries-recognized` for an
install-root entry that is neither an installed package nor AXM staging.
`axm lint --fix` adds no declarations and removes nothing.

Agents read the user scope and the project together, so `axm lint` also
reports what the other scope contributes. `workspace/project-outputs-not-shadowed`
warns when a project skill or subagent shares its name with a user-scope output
the same agent reads; the agent decides which copy it loads.
`workspace/user-outputs-have-settings` warns when user-scope agent outputs carry
AXM ownership proof but `~/.axm/workspace/axm.json` is missing or unreadable. In
a folder without `axm.json`, lint reports `workspace/initialized` instead of
failing, and `workspace/agent-content-has-settings` warns about agent
instruction files and agent directories there. A project folder that is the
user home has no separate user scope, so these checks skip it.

User scope uses `~/.axm/workspace/axm.json`,
`~/.axm/workspace/axm.lock`, and the same source-address acquired
package scheme under `~/.axm/workspace/agent_extensions/`; the authority
relationships are otherwise the same. Its runtime state is the inner
`~/.axm/workspace/.axm/` directory. User scope has no authored type roots.

## Accepted external resolution

`axm.lock` is a TOML file at lockfile version 1 (`version = 1`). It contains
external resolutions and projection currency:

```toml
#:schema https://axm.sh/schemas/axm-lock.schema.json
# Generated by axm; do not edit by hand. See: axm help workspace-state
version = 1

[[package]]
id = "registry.agentxm.ai/@acme/skills/review"
source = { registry = "https://registry.agentxm.ai" }
version = "1.0.0"
archive = "sha512-…"
publisher = "hbnd_…"
tree = "sha256-tree-v2:…"

[skills]
review = { package = "registry.agentxm.ai/@acme/skills/review", name = "@acme/skills/review" }

[projections.rules]
contract = 1

[projections.rules.units."AGENTS.md"]
gen = "sha256:…"
output = "sha256:…"
```

Each `[[package]]` record describes one retained package once: its `id`, its
`source` locator, the immutable snapshot, and `tree`, the integrity of the
complete retained tree. The `id` is the package's directory under
`agent_extensions/` (see Retained package addresses below), so the record and
the directory never disagree.

The binding tables `[skills]`, `[subagents]`, `[rules]`, `[hooks]`,
`[knowledge]`, and `[packs]` are keyed by the local name in `axm.json`. Each
binding names the `package` record it selects and the declared `name`
(`@owner/<type>/<name>`, or a bare name for an identity without an owner). A Git
binding also records the `spec` revision the source asked for, and a component
of a vendor skill distribution records its `component` paths. MCP selections
are `[[mcp]]` rows identified by `package` and `@owner/mcps/<name>`. Local
connection names belong to `axm.json`. Multiple selections can share one
package record and directory, including different native kinds and multiple
MCP connections.

Registry snapshots pin `version`, `archive` integrity, and `publisher` binding.
Git snapshots pin `commit` and `git-tree`. Local snapshots pin a tree at
project-relative or absolute source coordinates. HTTP snapshots preserve the
logical source and the accepted `artifact` manifest for exact replay. Direct
HTTPS ZIP, tar, and gzip tar archives support manifest-backed extensions of every
kind, including Knowledge and Packs. Select an extension by name or
source-relative path, for example `axm knowledge install
https://example.com/extensions.zip --knowledge handbook`. An archive URL can also
select `#extension=knowledge%2Fhandbook`; the existing `#skill=` selector remains
accepted. Standalone HTTPS `SKILL.md` documents and well-known skill indexes
remain skill-specific. To repeat an archive install, include the original entry
selector. AXM can reuse a saved selection only when the request uniquely
identifies the package and component. The parent URL alone cannot distinguish
siblings. Restore and reinstall verify the accepted archive digest. Use an
explicit update to accept changed upstream bytes.
Workspace-authored, bundled, inline, and command-history state do not belong in
the lockfile; for managed outputs it holds only the digests described above, in the
`[projections.<kind>]` tables after the bindings.

Acquired Pack records also carry their manifest version, content identity, and
complete `dependencies` declarations. Those accepted declarations preserve
membership and constraints when installed Pack files are missing or changed.
Authored Packs continue to use their current manifests. Settings determine the
roots and activation; orphan lock rows never make an extension desired. Knowing the dependency graph does not establish that
its content is present or safe to project.

Configured Registry names and the built-in `agentxm` name are locator
shorthand in `axm.json`; they are not lockfile identity. Once accepted, the
record's `source` carries the resolved Registry or Git URL directly. If a named
Registry now resolves to a different URL than the accepted record, lint and sync
block until an explicit lifecycle operation accepts the transition.

AXM writes the whole file on every change, in one canonical layout: records
sorted by `id`, bindings and units by key, in code-point order, so the same
state produces the same bytes on every machine. Comments and hand formatting do
not survive the next write. `[tool.<name>]` tables are reserved for other
tools; AXM preserves their scalar types and values on every write, including
large integers, negative-zero floats, and timestamp precision and offsets. It
does not use them for installation. Unreadable tool data prevents replacement.

Simple bindings remain inline; bindings with components use a binding table and
a component subtable. Each recorded output has its own table, with optional
`gen` and required `output` on separate lines.

The schema header supports editor checks for field shapes, names, and immutable
identifiers. The CLI additionally validates package references, Pack declaration
consistency and uniqueness, domain semantics, and TOML value fidelity.

### Git acquisition and revision behavior

Git locators may be a bare GitHub coordinate such as `owner/repo@v1.2.0`, a
`github:`, `gitlab:`, or `bitbucket:` shorthand, or a full `https`, `ssh`, or
`git` clone URL. `//path` selects a package directory within the repository.
AXM resolves the selected revision to a commit when it first installs the
package and records both that commit and the selected package tree.

When filtering a typed update with `--source`, a repository alone matches
all configured packages and refs in that repository. Specify a path to
select just that package or a ref to require that ref. For example,
`axm skills update --source 'https://github.com/acme/tools.git#axm:path=skills/review&ref=main' --preview`
selects the review package on main. Positional names and globs narrow the
selection further. Overlapping matches count once.

AXM uses the Git credentials already available to the `git` process, including
configured credential helpers and SSH agents. Terminal credential prompts are
disabled. AXM does not manage, persist, forward, or print Git credentials.

`--reinstall` reacquires the commit recorded in the lockfile; it does not
resolve the branch or tag again. If the remote no longer makes that commit
reachable, reinstall fails and names both the locator and recorded commit.
`axm update` advances a branch selector. Tag and commit selectors remain pinned;
for a semantic-version tag, update reports a newer remote tag when one exists
without changing the installation. Installing the same repository with a new
tag, such as `owner/repo@v1.3.0`, is an explicit selector change and appears in
preview before AXM updates the existing desired entry.

Git submodules and Git LFS object hydration are unsupported. LFS smudging is
disabled and submodules are not initialized. Contained source symlinks retain
their meaning; links escaping the package boundary are rejected.

### Retained package addresses

Acquired canonical packages live under `agent_extensions/` in project scope
and `~/.axm/workspace/agent_extensions/` in user scope:

- Registry: `registry.agentxm.ai/@acme/skills/review/`; a custom endpoint keeps
  its actual host and full endpoint path before the published identity.
- Git: `github.com/acme/toolbox/plugins/review/` for a package rooted at
  `plugins/review` in that repository.
- HTTP: the logical host and URL path, plus the selected artifact boundary.
  Only a direct Skill URL's terminal `SKILL.md` is removed; extensionless paths
  remain intact. Index selections retain their entry identity.
- Local: `_local/project/<source-path>/` or
  `_local/absolute/<volume>/<source-path>/`. File-backed Registries likewise
  retain their local endpoint coordinates.

Reserved or unsafe characters use reversible `~hh` byte escapes. Host ports,
Unicode, Windows-reserved names, and case are accounted for; credentials and
query secrets never enter directory names. Exact, case-folded, ancestor, or
physical-path collisions block before writes. Unknown content at a destination
is preserved, even if accepted lock state was lost.

One selected plugin retains its full package payload once. Selecting another
component reuses the accepted snapshot and does not activate unselected files.
The same sharing applies to co-located native kinds. Update advances all
bindings to a shared package atomically, including disabled selections and
members reached through Packs. If a retained component disappears, the update
blocks without replacing the package. Uninstall keeps shared content and its
accepted metadata until the last consumer is removed.

A Registry record's `archive` is the SRI SHA-512 digest of the published
archive. AXM verifies downloaded archive bytes before extraction, then records
`tree` over every regular-file path and byte in the extracted package.
Later edits, additions, removals, symlinks, unsafe paths, and case-fold collisions
can make the acquired tree disagree with its accepted identity. `axm lint`
reports that disagreement as canonical drift. The lockfile continues to identify
the accepted external source; checking a file does not accept its edits.

Use `axm fork` to create a workspace-authored extension under a new identity when
you want to maintain your own changes. Publish rebuilds only workspace-authored
extensions; installed external trees are never publication inputs.

AXM does not create or modify `.gitattributes`, formatter configuration, or
editor policy. The consuming repository owns those choices; AXM keeps package
identity strict and reports any resulting byte drift. Exclude
`agent_extensions/` from mutating formatters, lint fixes, and save-time rewrites.
If a repository needs protection from ordinary Git line-ending conversion, it
may add `/agent_extensions/** -text` to its own `.gitattributes`, but that rule
does not prevent other tools from changing acquired files and is not an
integrity guarantee.

## Recover an installed package

A fully satisfied repeat install at the same constraint needs no new lookup,
download, prompt, or write. If only an owned agent link is missing, use
`axm sync` to restore it. Leave the installed package in place.

When the entire installed package directory is absent, repeat install and
sync restore only the exact package recorded in `axm.lock`. This may require
network access. If AXM cannot verify the locked snapshot, it stops. A first
sync with no accepted record may still resolve a new declaration.

A directory with one missing file, a local edit, or an unexpected addition
is a conflict, even for a missing MCP manifest or an edited `SKILL.md`.
AXM preserves the package. `axm update --reinstall` can refresh an intact
copy at the locked resolution. It grants no permission to erase changes.

1. Check the reported path against the package record. Several extensions
   may share it. If ownership, permissions, or a link target is uncertain,
   stop and ask the workspace owner. Never move the original source, an
   agent link, or the whole `agent_extensions/` tree.
2. With authority over the affected package, move its entire installed
   directory to a new private location outside the managed tree. Preserve
   its contents and permissions. Keep `axm.json` and `axm.lock` in place.
3. Preview the affected configured root, then apply the reviewed change.
   For a directly installed skill, run `axm sync @acme/skills/review --preview`,
   then `axm sync @acme/skills/review` with your skill's identity.
   For a Pack member, select its owning Pack. Use the original scope,
   adding `--scope user` for a user installation.
4. Keep the saved directory for comparison. Verify the restored state with
   `axm check` on the same root. To maintain edits, fork the restored extension
   and apply the changes you want to the authored copy.

## Unsupported lockfile versions

AXM reads only `axm.lock` at lockfile version 1. Every ordinary
workspace-loading command checks a present lockfile before command-specific
work, and override flags do not bypass that check. The error names the lockfile
path plus its observed and supported versions.

A lockfile that declares a newer version needs a newer AXM: run `axm upgrade`
before accessing the workspace again. Do not run `axm init`, delete or replace the
lockfile, restore an older copy, or try to downgrade its version. The newer
state may contain meaning the installed AXM does not understand.

An unreadable lockfile instead receives permission or known-good restoration
guidance. Invalid TOML names its syntax failure, and other schema failures name
the invalid fields. Those diagnoses do not claim an unsupported version.

## Safe reconciliation

AXM stops an affected semantic closure when a configured Pack's routes are
unresolved (its authored manifest is absent, unreadable, or invalid, or its
accepted dependency declaration is unavailable), when an accepted resolution is invalid or
incompatible, or when a file-artifact target requires ownership evidence and is
unowned or ambiguously owned. A problem
confined to one identified extension stops that extension's closure alone;
independent ready closures still apply. Nothing is removed on the strength of
an unresolved Pack: an unknown membership never proves an extension absent.

Lint reports intrinsic workspace facts without modifying state. Use `axm sync`
for reconciliation work.

Ordinary sync may apply without another approval because it realizes intent
already accepted in settings, authored Pack manifests, and the lockfile. It
does not add, remove, or revise extension intent. Commands that establish or
change intent must instead expose and approve their exact candidate. Sync keeps
this distinction only while planning and apply remain transactional,
stale-candidate protected, closure-local, rollback-safe, and truthful about
partial convergence.

Every plan-bearing mutation constructs one execution candidate before writing.
Preview, human display, JSON output, approval, and apply refer to that same
candidate ID. AXM fingerprints material desired, lock, manifest, canonical, and
target preimage state and rejects a stale candidate before its first write.

Application holds one atomic process lock per workspace at
`.axm/tmp/workspace-transition.lock`. Settings, accepted
lock state, canonical content, and owned outputs needed by one closure commit
together, and closures settle independently: a handled failure or
interruption restores the affected closure's protected targets — staged and
published by rename, never leaving a partial target — while closures that
already committed stand. The lock is refreshed while its owner runs and
reclaimed after abrupt process death; a later mutation converges surviving
authoritative and owned state.

AXM prepares and validates package content in a sibling staging directory, then
publishes it into the canonical directory by rename, so a canonical directory
only ever holds a whole tree. The next mutation removes stale staging content
and recovers a prior tree left in the sibling backup by an interrupted
replacement before reconciling again.

## Transient files and caches

Durable project authority stays in `axm.json`, `axm.lock`, authored roots,
and `agent_extensions/`. AXM uses unique children of ignored `.axm/tmp/` only
for project-local scratch and removes that directory when it becomes empty.
Invocation scratch and transaction rollback
snapshots use uniquely prefixed operating-system temporary directories.

Atomic file writes use exact `<target>.tmp.<unique>` siblings. Atomic package
publication uses only exact `<package>.axm-staging` and
`<package>.axm-backup` siblings. A later writer cleans only names it owns;
unrelated neighboring files and scratch children are preserved. AXM does not
persist command-intent journals, recovery markers, or receipts.

Registry archives and update-check state are performance-only data in the
platform cache directory. Invalid or corrupt cache data is ignored or removed
and rebuilt; it is never workspace authority.

## Workspace files

- Change project intent through AXM commands or `axm.json`.
- Treat `axm.lock` as generated accepted-resolution and projection-currency
  state; do not hand-edit it. AXM rewrites it whole, so edits and comments do
  not survive. Other tools may keep their own data under `[tool.<name>]`.
- Commit `axm.json`, `axm.lock`, authored roots, and `agent_extensions/`;
  ignore `.axm/` runtime state.
- Keep acquired `agent_extensions/` content byte-for-byte unchanged and exclude
  it from mutating repository tools.
- Use `axm lint` for read-only workspace facts.
- Use `axm sync --preview --json` to inspect reconciliation, then `axm sync` to
  apply it.
- Use `axm sync --preview --fail-on-change --json` as a read-only CI
  convergence assertion.
- Use explicit lifecycle commands when desired intent must change.

When acquired content drifts, compare the current checkout with the bytes Git
would commit:

```bash
axm lint
axm lint --staged
```

If workspace lint fails while Git-index lint passes, the staged package bytes
are intact and the checkout was changed by Git, an editor, a formatter, or an
unstaged edit. If both fail, the package bytes staged for commit also differ
from the accepted tree. Stage newly installed package files before using the
Git-index comparison to diagnose them.

## Extension coverage

The model covers skills, MCP extensions, subagents, rules, hooks, knowledge
bundles, and packs. Packs contribute desired members only through a configured
Pack and its authoritative dependency declaration. A lock-only Pack or member
is not reachable.

A direct `enabled: false` declaration wins over pack activation. Retained
canonical content and accepted resolution may remain while agent outputs
and Knowledge discovery are absent.

## MCP connections

`axm mcps list` shows one row per local connection. Multiple connections
can share one MCP extension. Updating that extension affects all of them.
An inline connection is defined entirely in `axm.json`. It participates in
`axm check`, `axm lint`, and `axm sync` but has no extension to update or
reinstall. See `axm help mcps` for examples.

To check the agent’s actual settings, use `axm mcps show <name>`. A declared
connection can be disabled or missing from an agent. An entry can also
exist but differ from the declaration. Use `axm sync --preview` to inspect
the proposed reconciliation before applying it.

## Agent output status

Previews, applied changes, and inspections use `agentOutputStatuses` to
describe the files and settings AXM manages for each agent. The status
alone cannot confirm whether the agent loaded or ran the extension.

- `projected` — AXM plans output for this agent.
- `current` — the output matches what AXM expects.
- `not-applicable` — AXM expects no output for this agent, for example
  when an extension is disabled or a pack's members supply the output.
- `unsupported` — AXM lacks support for this agent or scope.
- `blocked` — an obstacle prevents AXM from preparing or verifying the output.
- `failed` — expected output is missing, differs from the configuration,
  or could not be written.

Each row includes the agent ID, outcome, stable `reasonCode`, and an
explanation. The row or its enclosing item identifies the extension.
Additional details can include the output path or hook implementation.

Ordinary inventory reports `agents.configured` and `agents.observed` separately
from native outcomes. Its `inspection.state` is `not-requested`. Use
`axm show <identity>` or a typed command such as `axm skills show <name>` for
local evidence; `--all` selects every local subject. Each inspection item
separates desired, accepted, observed, retention, and native coverage. A complete
inspection can still find missing or modified output. Knowledge counts appear
in an inspected item's `knowledge` field after content inspection. Remote
`assessment` is independent.

Presence comes from current observations: the lockfile alone does not prove an
installation exists. An unreadable observation can report `installed: null`
and `observationDiagnostics`; healthy entries remain in the result.

## Where to go next

- `axm help settings` — desired workspace configuration
- `axm help axm-lock-schema` — accepted-resolution lockfile schema
- `axm sync --help` — reconciliation flags
- `axm help packs` — pack reachability, constraints, and retention

## Diagnose before repairing

Use `axm lint --json` to identify ownership, compatibility, declaration, and
projection findings. Select `--scope user` only for the user workspace. Inspect
`axm list --json` for management and `axm sync --preview --fail-on-change --json`
for convergence; a preview changes nothing. Use each finding's rule ID and
suggested recovery instead of deleting files by guessed ownership.

`axm update --preview` shows permitted changes to the selected resolutions
and constraints. An unchanged update can leave a missing agent link untouched.
If your automation relied on update for repair, check convergence separately
and run `axm sync` for approved changes. After an applied update, each updated
extension with a root `CHANGELOG.md` names the versions it moved across that have
entries there and the installed file's path, in a line under its row and in the
machine output's `changelog` field. Read the file there for what changed.

When currency is relevant, `axm list --outdated --json` checks for updates.
Use `axm list --deprecated --archived --json` to find installations that are
deprecated, archived, or both, preserving both metadata objects and replacement
guidance. Either lifecycle flag can also be used alone; neither combines with
`--outdated`. These explicit assessments consult recorded sources; ordinary
`axm list` stays local. `axm upgrade --preview --json` checks the executable
separately. These checks may need network access; skipped or unavailable checks
do not establish currency or lifecycle status.

After an interactive update, AXM shows a single recommended removal for
confirmation or lets you choose actions before confirming a combined plan.
Use Up and Down to select an extension, Left and Right to choose Replace,
Remove or Keep, Enter to review the plan and Esc to cancel. Cancelling
preserves completed updates and leaves the decision open.

Choosing Keep or answering No to a single removal after an update saves
that choice in your local cache for this workspace. AXM asks again when
guidance or available actions change. Run `axm migrate` to reconsider at
any time. Archived status alone requires no action. Use `--verbose` for
publisher notes and detailed locations.

`axm migrate --preview` shows the recommended changes without writing.
`axm migrate --all` applies those recommendations in the selected scope.
AXM replaces enabled superseded extensions with available successors and
removes obsolete ones. If the successor is already installed independently,
enabled and usable from the same Registry, AXM leaves it in place and
removes only the superseded extension. It keeps disabled superseded extensions, unavailable
replacements, and unmaintained or other deprecations for manual review.
Change Pack-owned members through their owning Pack. Inspect publisher
guidance with `axm view <fqn> --json`. Replacement installs use the original
Registry and workspace agents. Source-specific configuration is not copied.
Hook and MCP execution changes still require separate acceptance.

For one direct installation, preview with `axm migrate <fqn> --preview`
and apply with `axm migrate <fqn>`. Non-interactive updates never choose
migration actions. Use `--scope user` to review user installations.

After an authorized repair, rerun the affected lint and convergence checks.
Verify the actual result before reporting success; preserve failed prerequisites
and avoid dependent removals until their replacements verify.
