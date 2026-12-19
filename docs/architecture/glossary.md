---
type: Architecture
status: stable
description: AXM-specific meanings of terms used throughout the architecture corpus.
depends-on:
  - "@agentxm/knowledge/agentxm#domain/extension-model"
---

# Glossary

This glossary defines recurring AXM terms whose meaning may not be clear from
ordinary usage. Shared extension terms such as agent extension, the extension
types including pack, and registry are defined by the
[Agent Extension Glossary](../../knowledge/agent-extension-engineering/src/glossary.md).
Platform terms such as extension version, extension archive, software package,
companion package, handle, and FQN are defined by
`@agentxm/knowledge/agentxm#domain/extension-model` and its related concepts.

This corpus does not use **namespace** as a synonym for a handle, an FQN's
owner scope, or a command group. Formal external meanings, such as the Package
URL namespace component or a repository namespace, remain unchanged.

## Workspace state

A **workspace extension key** combines scope, extension type and local name.
It identifies a record in one workspace. Two local MCP connections can share
a source and a locked version while keeping different keys.

| Term      | What it tells you                                                                      |
| --------- | -------------------------------------------------------------------------------------- |
| Declared  | A workspace setting or pack manifest explicitly names the extension.                   |
| Desired   | A direct declaration or a pack route includes the extension in the workspace.          |
| Enabled   | The effective activation choice calls for the extension to be active.                  |
| Locked    | The lockfile records an entry for this extension.                                      |
| Observed  | Inspection found a particular occurrence at a particular location.                     |
| Installed | Extension content is present locally. Presence alone says nothing about its integrity. |
| Managed   | AXM has authority over the specific content or output in question.                     |
| Current   | The observed state matches the expected state for the check performed.                 |

These properties can vary independently. For example, a disabled skill
can still be desired through a pack and have a lockfile entry even after
someone removes its local files. If inspection cannot read the directory,
presence is unknown.

**Direct membership** comes from a workspace declaration that includes an
extension. **Pack membership** comes from a pack that supplies it. An extension
can have both, and more than one pack can supply it. A preference that disables
a pack member does not add a direct route. See
[workspace inventory](workspace/overview.md#local-inventory).

## Operation result

**Resolution** selects a concrete version or immutable content identity from
a source. An **operation result** records what AXM proposed or did, including
the result for each unit of work. The **outcome** is the verdict derived from
that result, for example `applied`, `partial` or `blocked`.

An update that keeps the same selection can finish without inspecting local
files. Its result says whether an update was needed. [Sync](commands/sync.md)
checks which managed outputs need to change.

## Diagnostic ID

The UUID a failed invocation prints to identify its retained local diagnostic
record. It names local evidence for review or export; it is not an extension
identity or a remote support-ticket ID.

## Managed output

A file, configuration entry, directory, alias, or managed region AXM derives
from desired workspace state. Most managed outputs derive from canonical
extension content; others, such as inline MCP entries and instruction aliases,
derive directly from workspace configuration.

An **agent output** is a managed output in the form and location a configured
agent expects. Other managed outputs may belong to a shared workspace surface.

A **managed region** is the body between a pair of name-only fences, such as
`<!-- axm:rules -->` and `<!-- /axm:rules -->`, in the instruction target the
selected scope's settings plan, or in `.gitignore`. The same fences in any other
file are not a managed region.

## Authority

The right and responsibility to decide or change a specific unit of workspace
state. AXM establishes authority from authored configuration, accepted source
and resolution state in the authoritative lockfile, bundled identity, or
type-appropriate ownership evidence.
A path, name, or matching content alone does not establish authority.

## Accepted resolution

The exact external version or immutable content identity AXM accepted after
resolving a desired sourced extension. The authoritative lockfile records this
baseline so AXM can verify or, where supported, reacquire the same content. An
accepted resolution alone does not create a desired root.

## Authoritative lockfile

The generated, committed `axm.lock` project state (or user-scope
`axm.lock`) that records accepted external resolutions, package-tree
integrity, provenance, complete acquired-Pack dependency declarations, and the
generation currency and last-written digests of managed outputs. Configured Packs
use matching accepted declarations to derive member routes; settings still
establish roots and activation. A lock row alone never establishes output
ownership or physical cleanup authority.

## Authoring inventory

Locally available package content in an authored package directory. Inventory
describes content that inspection can find; workspace declarations establish
managed membership and activation. Version editing and publication use the
configured workspace-authorship authority described in
[Authoring](commands/authoring.md).

## Bundled extension

An extension whose canonical extension content is supplied and controlled by the running
AXM distribution. It is neither authored by the workspace nor acquired from a
configured external source.

## Canonical extension content

The local extension content from which AXM derives agent outputs. It may be
workspace-authored, installed from an external source, or supplied with AXM. The
canonical copy may differ from the extension archive it came from. A managed
output can link to canonical content or contain a generated copy. The output
path alone grants no editing authority.

Inline MCP definitions and workspace capability configuration are
authoritative settings, not canonical extension content. AXM does not create a
placeholder canonical copy merely to make them look like sourced extensions.

## Configured agent

A coding agent selected in workspace settings to receive AXM-managed outputs.
An agent may be supported by AXM or detected on the machine without being
configured for the workspace. Detection and support do not create configuration
or grant authority over the agent's native files.

**Agent output status** describes the output AXM plans or observes for an
extension and agent. **Runtime readiness** describes whether the agent can
use the extension. A matching MCP entry can still require sign-in. See
[agent capabilities and evidence](workspace/agents.md#evidence-and-product-identity).

## Contributor set

The set of extensions whose realization one ownership unit carries, derived
only from the desired-state graph — settings plus Pack expansion. A
single-contributor unit carries exactly one extension. An aggregate unit
carries every extension its membership rule reaches and is always written as a
whole from that set.

## External extension

An extension AXM acquired from a registry or another supported source, rather
than one authored by the workspace or bundled with AXM. AXM manages the
installed canonical extension content. Local edits do not make it
workspace-authored; changing that authority requires an explicit operation.
External does not mean public, remote, or unowned.

## Manifest

A type-specific metadata file describing an extension. Its filename, schema,
and allowed fields depend on the extension type. A workspace-authored manifest
is editable workspace configuration; a manifest acquired from an external
source is managed extension content.

## Local MCP connection name

The workspace-local identity of one MCP connection. It is the key in
`mcpServers` settings and in an agent's native MCP map or marked region. It may
differ from the published MCP extension name, and multiple local names
may reference one source identity while retaining separate realization choices
and secret namespaces.

## MCP source-resolution closure

All local MCP connections and Pack routes that reference one source identity.
The closure combines their version constraints and shares one accepted
resolution and acquired canonical package. Updating any member advances the
closure; shared source state remains until its final route is removed.

## Ownership unit

The smallest native unit of a managed output that AXM can own, observe, and
change independently — a directory, file, named entry, or marked region. Each
extension type declares its units and whether each carries one contributor or
many; the authority table in the
[extension architecture](extensions/overview.md#authority-and-coexistence) is
authoritative.

## Projection

The process of deriving managed outputs from desired workspace state.
For example, AXM projects enabled rules into a managed region of an
instruction file. A projection plan describes how to update that region.

MCP and hook outputs follow
[declaration authority](workspace/managed-file-ownership.md#native-declaration-authority).
Other outputs require the desired graph and planned native location to
authorize the change. Finding a file at that location proves neither
ownership nor permission to change it. AXM checks currency separately.

## Source

The origin from which an extension's canonical extension content is authored, resolved,
or acquired. A source may be workspace-authored, registry-hosted, another
supported external source, or bundled with AXM. A source reference alone does
not make an extension desired, establish an accepted resolution, or authorize AXM to overwrite
existing content.

A **source reference** is the user- or configuration-facing value that names a
source and may include a version constraint. A **source identity** is the
stable origin AXM accepts and records in the authoritative lockfile.

## Semantic mutation closure

The smallest set of workspace state that must validate, change, and roll back
together. Reachability relationships, combined desired/lock/canonical
postconditions, shared native ownership units, and invariants requiring joint
validation connect work into a closure. Physical co-location in one settings,
lock, or native file does not by itself connect otherwise independent work.

## Source host

A configured service or endpoint through which AXM resolves source references.
A source host says how to reach a source; it does not identify a particular
extension or version.

## Unowned content

Observed content for which AXM cannot establish authority. Unowned describes
AXM's relationship to a specific occurrence, not the extension's lifecycle or
the validity of the workspace. Depending on its type and location, unowned
content may coexist independently, collide with desired output, or make
authority ambiguous. Reconciliation does not adopt, rewrite, or remove it.
Explicit `mcps adopt` or `mcps import <name> <extension>` can transfer ownership
of a selected, losslessly representable native MCP connection. Otherwise, manual
preservation, relocation, or removal owns recovery when it blocks required AXM
output.

## Workspace

The local AXM management boundary whose configuration, authoritative lock
state, canonical extension content, inline definitions, and managed outputs
describe and realize one desired state. A workspace operates in either project
or user scope.

## Workspace-authored extension

An extension whose canonical extension content belongs to and may be edited
directly by the workspace. AXM may validate, project, and publish it, but does
not overwrite or delete its content as an incidental lifecycle or recovery
action.

## Workspace scope

The workspace boundary selected for an operation: project or user. Workspace
scope determines which workspace state and managed outputs a command may read
or change. It is distinct from selecting particular extensions within that
workspace.
