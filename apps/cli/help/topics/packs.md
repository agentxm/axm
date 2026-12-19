# Packs

Before distributing package-root files, read `axm help publish` for the
Registry-only archive policy and effective preview.

Project-authored pack packages live in `./packs/<pack-name>`; acquired packs
use the source-addressed retained-package scheme. For example, a
Registry pack lives in `./agent_extensions/registry.agentxm.ai/<@owner>/packs/<pack-name>`.

## Inspect pack membership

`axm list` shows contributing pack names and active member counts in
Management. A direct declaration can also belong to a pack.
Use `--verbose` to expand a shared member’s `+N` into all contributing packs.

`axm list --by-pack` groups extensions under each contributing pack. Combine
it with `--type skill` to see only skills. Shared members appear in each
applicable group and count once in the summary.

`axm list --json` keeps one item per extension. Members include `packOrigins`
with the fully qualified names of active packs. Pack items include
`activeMemberCount` across all types, even with filters. Disabled packs
contribute zero members. An unavailable count is `null`.

## pack.json

[`pack.json`](https://axm.sh/schemas/pack.schema.json)

Run `axm help pack-schema` to print the raw JSON Schema.

## Authoring and editing packs

Run `axm packs new <name>` to scaffold a managed pack. Use `axm packs add <name> <extension>` and `axm packs remove <name> <extension>` to edit dependencies when possible. `<name>` accepts the configured local name or a unique configured pack FQN; ambiguous FQNs must be replaced with the local name AXM reports.

Use `axm packs show <name>` to compare desired membership, accepted
external resolution, canonical observation, and graph problems. Each member
shows its authored declaration (range, and an explicit Registry endpoint or the
Pack's inherited source), the local names it is installed or connected under,
the source it is bound to, and whether its resolution is accepted, authored,
or unresolved with a reason. A
workspace-authored pack manifest is authority immediately; edit it through pack
authoring commands when possible, then use `axm sync --preview` and `axm sync`
to reconcile affected members and managed outputs. Never hand-edit accepted lock
rows.

Run `axm packs publish <name>` to release a new version. Install with `axm packs install @owner/packs/<name>`.

Pack publication keeps the requested selection narrow by default. Use
`--include-dependencies` with either `axm publish` or `axm packs publish` to add
workspace-authored dependencies of selected packs. A dependency that is not
workspace-authored remains a Registry reference and is never an upload
candidate.

Included dependencies publish before packs that reference them. A selected or
included version the Registry already has is skipped as already published
without being rebuilt or validated, and a new pack that depends on it still
uploads. Run `axm help publish` for the complete existing-version rule.
The Registry validates every declared pack dependency whether or not it is
included in the local publication selection.

## Pack dependencies

Bundle extensions by defining the pack dependencies in `pack.json`. Each key uses the same fully qualified form as the extension directories (`<@owner>/<type>/<name>`, with the plural type segment):

```
"dependencies": {
  "@acme/skills/brick-building": ">=1.2.3",
  "@acme/subagents/brick-layer": ">=1.0.0"
}
```

`axm packs add` writes a lower-bound range from the member's resolved version.
This tracks the latest published member while recording the version observed
when the member was added, so publishing a new member release does not require
republishing the pack.

A narrower hand-authored range stays valid and is never widened automatically.
Prefer that only when a member release is known to break the pack, and note the
SemVer caret boundaries when you do: `^0.0.4` stops before `0.0.5`, `^0.4.2`
stops before `0.5.0`, and `^1.2.3` stops before `2.0.0`. For pre-1.0 members a
caret is effectively a pin to the current patch or minor, so every later member
release needs a manual constraint review.

Pack `dependencies` are install-time constraints: AXM selects and installs a
member version satisfying each range. The common manifest `packages` field is
different. Its Package URL and optional VERS range recommend a companion
ecosystem package but do not install or select that package.

Adding an already-declared dependency with a different resolved constraint
replaces that constraint explicitly. Removing the final dependency is valid;
empty packs remain authorable. `--preview` shows the resulting manifest
candidate without writing it.

Resolution prefers a matching configured workspace package. If
that workspace version does not satisfy the constraint, AXM fails without
falling back to the Registry. Registry resolution is used only when there is no
matching configured workspace authority.

Minimum release age applies to the pack and every Registry-resolved member as
one atomic graph. A held member holds the complete pack graph: workspace-wide
update leaves that graph unchanged and continues, while an install, `axm sync`,
and a targeted update preserve the complete accepted, usable graph or stop
without writing. A named `axm install @owner/packs/name` selects the pack
release it names, and still holds each member it selects by range. A
targeted `axm update @owner/packs/name --ignore-release-age` bypasses the policy
for the pack and all of its Registry dependencies for that invocation, and the
result identifies each bypass by dependency path.

A targeted update of a pack-only member preserves pack ownership: AXM resolves
within the intersection of every owning pack constraint, updates only that
member's accepted and materialized state, and leaves settings and owner pack
content unchanged. Supplying a version range for a pack-only member is blocked;
edit the authored pack constraint with `axm packs add`, or update a published
owner pack with `axm update @owner/packs/name`.

Configured Packs expand desired state across skills, MCP extensions,
subagents, rules, hooks, and knowledge bundles. Authored Packs use their current
manifest; acquired Packs use their matching accepted dependency declaration. AXM
keeps owner, type, locator, and constraints when combining direct and pack
origins. Missing acquired files do not erase accepted dependency relationships.
A missing or invalid authored manifest, or unavailable accepted declaration,
leaves routes unresolved and blocks cleanup that depends on their absence.
Removing a pack retains members still
required directly or by another pack.

A Pack-only Knowledge member follows its own manifest's `instructionEntry`
default. A workspace override is expressed by a matching direct `knowledge`
settings entry, not by Pack overlay data. That direct root contributes its
source constraint and remains desired after Pack removal; see `axm help
knowledge` for the effective instruction-entry gates.

At publication time, the Registry requires every dependency to identify a
public, active extension with at least one installable version satisfying the
declared range. Private dependencies are rejected even when the pack is
private. A deprecated dependency remains resolvable but produces a warning.
Publication failures name each unavailable dependency and the corrective action
needed before the pack can be released.

## Cross-extension dependencies and references

Author every non-pack extension as self-contained by default. Its instructions,
configuration, scripts, and runtime behavior must not require or invoke another
extension, reference another extension's files or capabilities, or assume
another extension is installed. Remove the dependency or place the required
material inside the extension.

The only supported exception is deliberate pack composition. The referencing
extension and every required target extension must be direct dependencies of the
same pack. Set the referencing extension to `standalone: false` and name that
shared pack in `recommendedPacks`. A `recommendedPacks` entry is metadata; by
itself, it does not install the pack or its members or guarantee their presence.

Standalone extensions may still belong to packs and may recommend packs when
the relationship is optional. Pack membership alone does not make a member
non-standalone.

Packs install their members together but do not create a shared path namespace.
An extension never references another extension's files by path, in any form:
`..` traversal, absolute machine paths, scope-root-relative paths, agent
outputs such as `.agents/skills` or `.claude/skills`, and canonical
`<retained-package-root>/src/<path>`
locations are all excluded. AXM does not parse, infer, resolve, or rewrite such
references, and no such path is guaranteed to exist where the reading agent
works.

Name the required sibling by its extension identity and resolve it through the
manager's or host's own discovery: the workspace instructions file, the host's
skill list, `axm knowledge concepts` for Knowledge bundle concepts, and
`axm list` for installed and enabled state. Name a concept by its title or slug
within the named bundle. Hand work to a sibling skill by invoking it by name; a
file inside another skill is reachable only by activating that skill. If the
required sibling or its guidance cannot be resolved, stop and name the missing
pack dependency.

Paths inside one extension are unaffected: `references/policy.md` or
`scripts/validate.sh` within the same package stay correct.

## Lifecycle

Packs support the same lifecycle verbs as other extension types:

- `axm packs install <source> [--preview]` resolves the complete member graph
  before applying it. The preview names every canonical package that will be
  created or updated and every exclusive package that will be deleted.
- `axm packs update [--preview]` re-resolves every enabled pack's configured
  version constraint and reconciles additions, removals, and shared members.
- `axm packs disable <name> [--preview]` keeps the Pack's settings entry,
  accepted resolution, and canonical package while suspending its contribution.
  It explicitly withdraws or natively disables exclusive MCP and Hook units,
  removes exclusive owned outputs, and retires unreachable member packages
  when safe. Other desired routes retain shared members.
- `axm packs enable <name> [--preview]` restores the Pack's contributions using
  its accepted dependency declaration. Members whose canonical content was
  retired may require acquisition from their sources.
- `axm packs uninstall <name> [--preview]` removes the pack and only members
  whose final origin disappears. Native MCP and Hook registrations remain;
  this does not prove execution stopped. If they still invoke member package
  code, disable those members explicitly before retrying package removal.
- `axm packs unpack <name> [--preview]` promotes each member to direct settings
  provenance and then removes the pack.

Each verb applies one pack and its complete member graph as a single
transaction. If a pack or member cannot reach its promised postcondition, AXM
rolls back the whole graph. Member code referenced by a native registration
may remain until a subsequent sync after explicit withdrawal. Unpack preserves
members by promoting their provenance in the same transaction that removes
the Pack.

Direct intent has precedence over membership: an explicit member
`enabled: false` stays disabled even when an enabled pack requires it. A direct
enabled declaration or another enabled pack keeps a shared member active when
one pack is disabled. Preview, list, sync, and JSON output expose the relevant
origins so this precedence is visible.

## No transitive dependencies

Packs may not depend on other extension packs. A pack's dependency graph is exactly the extensions it lists.

## Recommended packs

`recommendedPacks` records metadata and does not install the pack or any of its
members. Extensions designed to work with a specific pack should use the bare
pack reference — do not include a version range:

```
{
   "recommendedPacks": [
      "@acme/packs/bricks"
   ]
}
```

When a pack lists an extension as a dependency and the extension lists that pack as recommended, the registry marks both sides of the relationship as **official**. Either side may declare alone; the badge appears only when both agree.

When you publish both an extension and a pack that bundles it under the same owner, always declare the pack in the extension's `recommendedPacks` — it costs nothing and earns the Official badge in the registry.

See the individual help topics for each extension type for more details.

## Standalone extensions

`standalone` defaults to `true`, and pack membership does not change it. Set it
to `false` only when the extension requires a pack sibling it names by extension
identity, as described under
[Cross-extension dependencies and references](#cross-extension-dependencies-and-references),
then list the shared pack in `recommendedPacks`. A standalone extension may
still belong to or optionally recommend a pack.

## Where to go next

- `axm packs --help` — full pack subcommand surface
- `axm help workspace-state` — desired graph, accepted resolution, observation, and retention
