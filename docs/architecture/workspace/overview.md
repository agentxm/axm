---
type: Architecture
status: stable
description: The relationship among user intent, desired state, current state, ownership, and safe workspace changes.
depends-on:
  - ../overview.md
  - ../principles.md
---

# Workspaces

The shared product model defines a workspace as a local scope in which AXM
manages extensions. This document defines AXM's architecture within that
boundary.

An AXM workspace records explicit user choices and contains the state needed to
realize the resulting desired state across coding agents and shared workspace
surfaces. Reliability depends on keeping user intent, workspace configuration,
desired state, and current state distinct.

## Responsibilities

The workspace model owns:

- the separation of configuration, desired state, and current state;
- configured agent targets and workspace capability state;
- authority and ownership for canonical extension content, inline
  configuration, and managed outputs;
- reachability and retention across direct and Pack-derived routes;
- the relationship between authoritative lock state, content, and managed outputs;
  and
- safety boundaries for changes within one workspace scope.

## Non-responsibilities

The workspace model does not own:

- shared AgentXM product definitions, which come from the AgentXM Knowledge
  bundle;
- the fields and editing rules of `axm.json`, which belong to
  [Workspace settings](settings.md);
- configured-agent semantics, which belong to [Coding agents](agents.md);
- canonical instruction files and aliases, which belong to [Instruction
  files](instruction-files.md);
- source selection and resolution policy, which belong to [Sources and
  resolution](sources.md);
- accepted external source identity, immutable resolution, and lockfile
  persistence, which belong to the [Lockfile](lockfile.md);
- evaluation and recovery coverage of invalid workspace state, which belong to
  [Workspace invariants](invariants.md);
- which command expresses an action, which belongs to
  [Commands](../commands/overview.md);
- type-specific canonical state and realization, which belong to
  [Extensions](../extensions/overview.md);
- diagnostic and reconciliation behavior, which belong to
  [Lint](../commands/lint.md) and [Sync](../commands/sync.md);
- Git attributes, checkout conversion, editor behavior, and formatter policy,
  which belong to the consuming repository; or
- agent-specific serialization mechanics, which belong to adapters and their
  tests.

## From user intent to desired state

User intent is the outcome the user means to achieve. AXM cannot know unstated
intent; it acts on choices the user expresses through commands or direct edits.

Workspace configuration records those durable choices: directly requested
extensions, version constraints, agents, activation, inline definitions,
workspace capabilities, and workspace-authored manifests. The [workspace
settings design](settings.md) owns `axm.json` in both workspace scopes. Project
scope keeps it at the project root; user scope keeps it at
`~/.axm/workspace/axm.json`. AXM combines that configuration with
authored Pack manifests and accepted locked Pack metadata to derive the
complete desired state, including Pack members and the outputs required for
configured agents.

The lockfile authoritatively records accepted external source and immutable
resolution state. Installed files and managed outputs realize current state.
Neither creates desired state on its own. Some
desired capability state, such as inline MCP configuration and instruction-file
management, does not require a sourced extension or canonical extension
content.

## Workspace state

| State                       | Role                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| Workspace configuration     | Records the user's explicit, durable choices in [settings](settings.md).                     |
| Desired state               | Describes desired extensions, activation, agents, and workspace capabilities.                |
| Authoritative lock state    | Records accepted immutable external resolutions and provenance; see [Lockfile](lockfile.md). |
| Canonical extension content | Holds authored, acquired, or bundled content from which managed outputs are produced.        |
| Inline configuration        | Authoritatively defines a managed capability directly in settings.                           |
| Managed outputs             | Present desired capabilities in agent or workspace-native surfaces.                          |
| Observed content            | Records what exists without implying desired state or authority.                             |

Workspace configuration answers which explicit choices the user has made.
Desired state expands extension choices through Pack membership and derives
the outputs required by configured agents and workspace capabilities. Accepted
lock rows and existing files do not make an extension or capability desired
(the executable specification
`cli/lock-state-never-creates-reachability` in the
[specification catalog](../../../specifications/catalog.md) owns the
lock-state obligation).

### Local inventory

A [workspace extension key](../glossary.md#workspace-state) groups observations by
scope, extension type and local name. The desired graph retains every direct
and pack route. Inventory counts a record with both routes once under `direct`
and lists the packs that also supply it. A record supplied only by packs
counts once under `pack`. An accepted
resolution contributes source and version evidence. Neither a lock row nor a
configured agent proves that a file exists or that an agent can use it.

Each MCP connection has its own inventory record, even when several
connections share an extension. A direct inline connection contributes to
inventory and configuration checks, never to package totals. Its observed
presence describes a native entry. Only inspection can establish whether
that entry matches the workspace declaration.

Each logical agent occurs once in each set of configured and observed agents.
Multiple scanners, paths and native units can explain the same observation.
Keep those locations and their reader declarations available independently.
Agent filters use the union of configured and observed identities before
detailed inspection. A potential reader alone does not establish observation.

Root and typed lists project those records through one inventory contract.
Count logical rows after selection and retain the total before assessment
filters. Ordinary inventory stays local. A failed observation can leave
presence unknown. Only a positive absence observation supports a missing
content finding. Show and check retain subject-level evidence and coverage,
including unresolved requests and competing claims that an inventory row
cannot settle. Sync inspects the material and managed outputs required to prove
convergence.

## Authority across workspace surfaces

AXM interacts with three distinct surfaces. Authority must be established on
the surface being changed; it does not transfer merely because the same name or
content appears on another surface.

### Canonical extension content

Canonical extension content has one of three authorities:

- **Workspace-authored:** The workspace is the source. AXM never overwrites or
  deletes it as an incidental lifecycle or recovery action.
- **External:** AXM installed a copy from a registry or other supported source.
  The extension remains AXM-managed even if its local bytes change, but the
  drift blocks its use until explicit recovery; ordinary sync does not
  overwrite it.
- **Bundled:** The running AXM distribution supplies and controls the content.
  The official AXM skill retains `source: workspace, origin: bundled` in settings;
  this representation does not grant authorship or bare-publish eligibility.
  Other workspace authorship requires the exact workspace source, map key matching
  the manifest name, and the configured owner matching manifest authority.

Project workspaces keep those authorities physically distinct. Authored
packages live in the type-specific roots declared by `axm.json`, defaulting to
`skills/`, `rules/`, `knowledge/`, `subagents/`, `hooks/`, `mcps/`, and
`packs/`. Acquired packages live beneath `agent_extensions/` at their actual source
address. Network sources use the host and complete repository or Registry
endpoint path; local sources use `_local/project/` or `_local/absolute/`
coordinates. Registry packages append their published owner, kind, and name;
Git packages retain their repository-relative package boundary. HTTP sources
retain their logical URL and selected artifact boundary. Configured aliases and
transport-family labels do not replace source addresses.

A package directory is independent of its selected extension kinds. All selected
components share one complete retained snapshot, including unselected files.
Adding a selection uses the accepted snapshot; update replaces it atomically for
all consumers. [Lockfile](lockfile.md) owns accepted resolution and retention.
Address segments use reversible escaping for unsafe or reserved filesystem
names. Exact, case-folded, ancestor, and physical-path collisions fail preflight;
AXM never invents a suffix to hide a collision. Unknown content is preserved,
including after lock loss. The ignored `.axm/` directory is runtime state, not
project configuration or canonical package inventory.
User scope mirrors the project workspace contract under `~/.axm/workspace/`:
`axm.json`, `axm.lock`, `agent_extensions/`, and `.axm/` runtime state.
It has no authored type roots; user-authored `workspace` sources and authoring
commands are project-only. The bundled AXM skill uses an internal static
package, not a user-authored root. User-scope agent outputs remain under
each agent's native user root.

The containing `~/.axm/` directory is AXM application state, not itself a
workspace. It owns the self-managed `bin/axm` executable, `install-meta.json`,
and short-lived restricted state such as pending login. Performance caches,
including update-check state, use the platform cache directory. AXM has no
`trust.json` state file.

Changing an extension among workspace-authored, external, and bundled authority
is an explicit operation. A lock row or recommended Pack does not silently
change authority.

Locally authored package files can exist without a workspace declaration.
Filesystem presence alone does not establish managed membership or an accepted
external resolution. Authoring commands can create content and declarations
together; their specifications define the resulting activation state. Cleanup
uses ownership and desired state rather than treating an unconfigured authored
directory as disposable.

Externally acquired content is managed installed state only when AXM can relate
it to accepted source and resolution evidence. If that authority cannot be
established, AXM preserves the content and reports the ambiguity rather than
treating its location as permission to adopt or remove it.

### Agent-native content

Agent-native surfaces may contain content created by AXM, a user, or another
tool. Each extension type defines its smallest independently owned unit and
whether unrelated units can coexist. AXM does not require exclusive ownership
of a native file or directory when a narrower safe boundary exists.

Instruction files are a shared workspace-native surface with independently
owned regions and aliases. Inline MCP definitions are authoritative settings;
their native entries are derived agent outputs. Neither case requires
canonical extension content merely to fit the ordinary sourced-extension flow.

### Managed outputs

Native MCP and Hook outputs use
[native declaration authority](managed-file-ownership.md#native-declaration-authority).
For other file artifacts, AXM owns only outputs the desired graph plans at a
planned location: a name-only fenced region in the planned instruction target,
a declared whole file at its planned native path, or a link or copied directory
with its type-specific proof. That authority survives ordinary formatting or
serialization changes. Name, path, byte equality, and recorded lockfile rows
are observations, not ownership proof; a recorded row together with an exact
byte match is only deletion evidence.

## Reachability and retention

AXM-managed installed state is retained when its extension is reachable from
desired state. Direct extension configuration and enabled Pack membership can make an
extension reachable. Lock rows do not keep an otherwise undesired extension
installed (the executable specification
`cli/lock-state-never-creates-reachability` owns the obligation).
Workspace-authored inventory is preserved by authorship, not retained by
desired-state reachability.

A disabled leaf remains desired: AXM retains or acquires its canonical content
and accepted identity, while withdrawing its active outputs. A disabled Pack
also remains desired, but contributes no member routes. Members whose last
route disappears lose active management. Native MCP and Hook registrations remain;
other owned outputs and accepted records follow their lifecycle rules;
members reached directly or by another enabled Pack remain. Re-enabling a leaf
uses its accepted content. Re-enabling a Pack realizes its resulting dependency
graph, including acquiring members that were retired.

Removing one route to an extension does not remove it while another desired
route still reaches it. Desired state is evaluated from one explicit input
view — the selected and inherited settings, the accepted resolutions, and one
observation of each authored Pack document — and records what it knows about
each Pack's membership separately from the problems it found. Acquired Packs
use the complete declaration in their matching accepted row, independently of
installed file availability. An absent, unreadable, malformed, or schema-invalid
authored manifest, or missing or incompatible acquired declaration, leaves the
affected routes unresolved. Unknown
membership never proves an extension absent: cleanup and retirement that
depend on knowing every desired route wait while any active Pack's routes are
unresolved, and a problem confined to one identified extension blocks that
extension's closure alone.

Registry packs depend on registry extension identities and version constraints.
The accepted declaration supplies a Registry Pack's dependency meaning; its
local copy is checked separately before projection or replacement. Workspace-authored pack
manifests are workspace configuration and may be edited directly.

## Accepted external resolutions

The [lockfile](lockfile.md) records accepted external source identities. An
incompatible resolution blocks reconciliation until an explicit transition.
Update owns advancement. Capabilities without an external source have no
fabricated resolution row.

[Installed package recovery](lockfile.md#installed-package-recovery)
distinguishes an absent package directory from a damaged one.
Package-tree identity remains exact across paths and bytes; it does not
normalize line endings or formatter output. AXM detects drift but does not
create or modify `.gitattributes`, editor configuration, or formatter policy to
prevent it. Those controls remain consumer-owned because they apply across the
repository and cannot provide a complete integrity boundary for acquired
content.

## Output reconciliation

Managed outputs are derived and AXM-owned only while AXM can prove unit-local
authority. Every agent adapter and workspace-surface writer follows the same
rules for file artifacts. Native MCP and Hook configuration instead follows
[native declaration authority](managed-file-ownership.md#native-declaration-authority).

- Create a missing AXM-owned output.
- Restore an AXM-owned output whose authoritative-input generation is stale.
- Remove an obsolete AXM-owned output.
- Preserve independently coexisting unowned content.
- Block on an unowned collision or ambiguous ownership and never overwrite it.

Generated document bodies are not inspected for currency. Valid ownership and
generation provenance establish whether their authoritative inputs are
current; body formatting or rewriting alone causes no work. Structured native
configuration instead compares decoded values, so equivalent serialization is
also a no-op.

An owned unit's required content is the deterministic rendering of its complete
contributor set: every enabled extension the desired state routes into that
unit, each represented exactly once. Ownership decides what AXM may change; the
contributor set decides what the unit must then contain.
[Extensions](../extensions/overview.md) defines each type's units and the
membership rule for each contributor set.

Writers enumerate contributors from the fully derived desired-state graph —
settings plus Pack expansion — never from raw settings entries, which omit
Pack-contributed members. An extension reached only through a Pack contributes
exactly as a directly declared one does. Lock rows, canonical content, and the
unit's own prior content never define membership. An operation that cannot
enumerate the complete contributor set writes nothing to that unit rather than
a partial rendering. Whether a written unit is current is a separate question,
answered by [projection facts](invariants.md#projection-facts) from the unit
itself.

For file artifacts, removing one contributor removes only that contributor's representation. A unit
is removed entirely only when its contributor set becomes empty, mirroring the
retention rule that an extension survives while any desired route still reaches
it.

Native MCP and Hook retention follows the declaration-authority contract above.
Unowned file artifacts may coexist only when the extension type establishes an
independent boundary. Content occupying a required unit is a collision; content
whose authority cannot be determined is ambiguous. AXM preserves both and
blocks only the affected work. AXM never adopts equivalent file content;
manual preservation, relocation, or removal owns recovery.

## Safe workspace changes

Two AXM changes to the same workspace scope must not interleave (the
executable specification `cli/changes-do-not-interleave` owns the
obligation). Immediately before writing, AXM checks that the inputs and
targets still match the proposed change. If they do not, it writes nothing.

Workspace configuration, authoritative lock state, canonical extension content,
inline configuration, and managed outputs change atomically by semantic
mutation closure. Reachability, joint postconditions, shared native ownership
units, and joint invariants connect work; physical file co-location does not. A
handled failure rolls back only its closure while independent ready closures may
commit.

Abrupt termination must not leave a partly written authoritative file or lose
authored or unowned content. A later mutation converges from surviving
authoritative state without resuming or rolling back interrupted command
intent. [Workspace execution](execution.md) owns the structural
guarantees behind these changes, while [workspace invariants](invariants.md)
owns validity and recovery coverage.
