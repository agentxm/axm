---
type: Architecture
status: stable
description: Authority and recovery semantics of AXM workspace settings.
depends-on:
  - ./overview.md
  - ../system-wide/telemetry.md
---

# Workspace settings

Project-root `axm.json` is the human-editable source of truth for the explicit,
durable choices in a project workspace. User scope keeps the same filename and
role in `~/.axm/workspace/axm.json`. Each records configuration, not the complete dependency
graph or what happens to be installed.

Settings names desired extensions and capabilities. When a settings entry
references a workspace-authored extension, its manifest supplies canonical
extension meaning. Authored manifests outside settings remain authoring
inventory, not desired roots. Lock rows, canonical extension content, and
managed outputs must never be used to invent missing settings.

## Responsibilities

Settings records several kinds of choices that a user may reasonably make and
review:

| Configuration kind          | Architectural role                                                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Extension intent            | Names directly desired extensions, source or version constraints, activation, and per-extension realization choices, and configures members a Pack supplies. |
| Workspace realization       | Selects coding agents, inline definitions, and workspace capabilities such as instruction-file management.                                                   |
| Acquisition policy          | Names Registry endpoints, selects the default Registry, and constrains new resolution.                                                                       |
| Authoring defaults          | Supplies workspace identity defaults used for authoring and local resolution.                                                                                |
| Workspace validation policy | Configures lint behavior without declaring extensions desired.                                                                                               |

A sourced extension entry is a root of desired state. Pack members remain
derived from accepted locked Pack metadata or workspace-authored Pack
manifests; AXM does not flatten them into settings.

For a sourced MCP entry, the `mcpServers` map key is the workspace-local
connection name and the value identifies its package source. Several local
names may deliberately reference the same source. Their per-connection
activation and inputs remain distinct, while their source constraints
participate in one shared resolution closure. An inline MCP key is
also a local connection name, but its definition is settings authority and
does not join an external source closure.

An extension entry and capability configuration have different jobs. An entry
expresses whether one extension is desired and active and may hold
type-specific realization choices for that extension. Feature configuration
governs how a capability as a whole participates in the workspace. A
Knowledge entry's instruction-publication override, for example, is distinct
from both Knowledge-wide instruction publication and top-level
instruction-file management.

Whether a settings entry is desired intent turns on whether it declares a
source. A sourced entry is direct desired intent: it contributes its own source
constraint, combines with the Pack constraint, and remains desired if the Pack
route is removed. A source-less entry configures the member some installed Pack
already supplies under that local name. It carries preferences only —
activation, and the type-specific choices that entry type admits — and
contributes no dependency root, version constraint, source resolution, or
retention claim, so a Pack stays the sole owner of its member's version and
remains free to advance it.

Activation writes the entry this distinction requires. Turning a Pack-supplied
member off or on records a configuration entry rather than copying the member's
source and range into settings, which would fork the member into an
independent declaration the workspace never asked for. An entry that already
declares a source keeps it. A preference binds to one unambiguous Pack-supplied
identity under its local name: it cannot invent an alias or infer a source, it
stays dormant while every Pack supplying it is disabled, and a preference no
configured Pack supplies is reported rather than guessed at. Removing the last
Pack that supplies the member removes its configuration in the same transition;
removing the configuration alone restores inherited behavior without
uninstalling a member another route still reaches.

Instruction-file management is a first-class workspace capability represented
by the top-level `instructionFiles` object, not Rule configuration. Absence
means the capability has not been configured; an object enables it with
filename and alias preferences, and the literal `false` disables it.

Project and user scopes have separate settings files. Extension roots,
activation, configured agents, inline definitions, and workspace capabilities
remain local to the selected scope. A command changes only that scope.

Project settings also establish the physical authoring contract. User settings
do not: user scope installs acquired and bundled extensions but has no authored
type roots and does not accept user-authored `workspace` sources. The bundled
AXM skill is a reserved internal static package. Each optional project
type configuration may set a normalized, workspace-relative `dir`; absent
overrides default to `skills/`, `rules/`, `knowledge/`, `subagents/`, `hooks/`,
`mcps/`, and `packs/`. These roots must stay within the project and must not
overlap each other, `agent_extensions/`, `.axm/`, or agent projection roots.
The same roots are what the project offers when another workspace installs
from it as a source; see
[source-compatible distribution](../extensions/source-compatible-distribution.md#discovery-semantics).
The configured owner is required for project settings, and an authored entry
uses the exact source selector `workspace`. Its settings key and manifest name
must agree.

Some defaults and policies are intentionally layered for project operations.
Only registries are named in `sources`: a project definition takes precedence
over a same-named user definition, while the built-in `agentxm` Registry cannot
be shadowed. `defaultRegistry` resolves from project settings, then user
settings, then `agentxm`. A Registry location is one canonical endpoint — an
http(s) origin or a `file:` directory URL — so equivalent spellings name one
Registry and one credential origin. A selection that names no configured
source, or settings that cannot be read, is a failure and never selects
another Registry; an invocation decides it only when a command first needs a
Registry. Ambient credentials belong to the selected default alone. Git and
path locators are self-describing and do not participate in named-source
precedence. Project authoring and release policies
may fall back to user settings when the project has not made an explicit choice.
An explicit project value, including an empty exclusion list, wins. This
inheritance never imports user extension roots, agent targets, or activation
into project desired state.

## Non-responsibilities

Settings is not the complete desired-state model and does not describe current
workspace state.

| Settings does not own                                | Owner                                                                                                                        |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Expanding Pack members                               | Desired-state derivation from authored manifests and accepted locked Pack metadata                                           |
| Selecting and accepting an exact external identity   | Resolution and authoritative lock state                                                                                      |
| Proving extension content or managed outputs exist   | Observed filesystem and agent state                                                                                          |
| Materializing, updating, or removing managed content | Lifecycle commands and sync                                                                                                  |
| Authorizing native MCP and Hook entries              | Validated effective declarations; see [native declaration authority](managed-file-ownership.md#native-declaration-authority) |
| Establishing ownership of file artifacts             | Authorship and unit-local AXM ownership evidence                                                                             |
| Storing credentials or resolved secrets              | The user's environment or external secret store                                                                              |
| Choosing CLI telemetry behavior                      | Process or user environment policy                                                                                           |

## Authoring defaults and identity

Authoring defaults reduce repeated input without turning inference into user
intent. They resolve from an explicit command input, then project settings,
then user settings, then a safe built-in. An optional value with no expressed
default is omitted; a required value with no safe default blocks creation.

The configured workspace owner is an authoring and local-resolution default.
It does not authenticate the current user, confer Registry ownership,
establish an accepted external resolution, or grant AXM authority over
existing content. Authentication may verify a Registry operation or present an
owner choice, but it never silently supplies durable authorship.

Owner is the one authoring default that does not cascade across scopes.
Creation reads it from the selected scope alone, because content created under
an owner the scope does not record would leave the workspace failing its own
desired-state invariant. An explicitly named owner establishes the scope's
owner when it has none. A user-scope owner and a signed-in handle are named as
candidates when creation is refused; neither supplies one silently.

Owner, author attribution, publisher authorization, and license are distinct.
A configured license is an expressed legal choice; `UNLICENSED` is likewise a
deliberate choice rather than a fallback. External software-package identity
and runtime connection details are extension declarations, not values AXM can
derive from a workspace owner.

Authoring defaults do not import activation or targeting from user scope.
Activation and configured agents remain project workspace intent, and agent
targets never become portable manifest metadata. The
[authoring model](../commands/authoring.md) owns how commands apply these
defaults.

[Telemetry](../system-wide/telemetry.md) is not workspace desired state.
Project or user-scope `axm.json` does not enable or disable it, and Registry
request logging remains a separate service concern.

A settings entry expresses a durable choice. It does not prove that the choice
has been resolved or realized successfully.

## Editing and ownership

The workspace owns settings. Direct editing is a supported way to express
intent, and routine lifecycle commands make the equivalent narrow semantic
edits. AXM must preserve unrelated settings, unknown top-level data, and the
formatting of content it did not change.

Preservation does not make an unknown field valid. Lint reports unsupported
keys, while narrow writes retain unrelated content. Known objects remain strict
so a misspelled or unsupported option cannot be mistaken for an accepted
choice. Unsupported settings shapes are rejected; AXM provides no dual reader,
automatic migration or cleanup, alias, or downgrade mode.

Project `axm.json` should be committed with the workspace. Because it is
shared, it contains no credentials or resolved secret values. Configuration
that needs a secret stores a reference to an external value instead. User
settings remain machine-local under `~/.axm/workspace/`.

## Missing and invalid settings

A missing settings file contains no expressed workspace choices. `axm init` or a
lifecycle command may create it when that command clearly expresses new
configuration; read-only commands and sync do not reconstruct it from installed
files or lock state.

Project-workspace construction loads both project and user settings before it
resolves layouts, creates an operation snapshot, or supplies workspace services
to a command. Every present source must be readable, valid JSON, and valid
against the current schema. A failure in either source blocks every
project-workspace-backed operation, including inspection and diagnostics, until
the owning file is corrected. This validity prerequisite does not import user
extension roots, activation, configured agents, inline definitions, or
workspace capabilities into project desired state.

Unreadable, malformed, or schema-invalid settings are still user-owned
configuration. AXM identifies the owning file and fault and does not treat the
file as empty or unavailable, continue in a degraded state, rewrite it from
observed state, migrate it, or apply a lifecycle change that depends on
guessing its meaning. No override flag bypasses the prerequisite. The user or
agent repairs permissions, restores the file, or corrects its contents
directly, then reruns the original operation.

## Testing strategy

Behavior tests prove direct-edit equivalence, scope-local desired intent,
documented fallback precedence for defaults and policy, preservation of
unrelated and unknown data during semantic edits, refusal to guess malformed
or unsupported intent, the shared project/user construction prerequisite,
non-mutation and direct recovery after settings failures, schema-level decoded
equivalence, and transactional settings changes with the managed state that
depends on them.
