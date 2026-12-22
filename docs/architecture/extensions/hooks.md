---
type: Architecture
status: stable
description: How native Hook implementations, consumer configuration, declaration-selected activation, and execution evidence remain separate.
depends-on:
  - ./overview.md
  - ./targeting.md
  - ../workspace/overview.md
---

# Hooks

A Hook packages native event handlers and their resources. AXM selects a
compatible implementation and manages its native registration. The configured
host owns event delivery, execution, trust, and interpretation of responses.
Native payloads and decisions retain their host's meaning; selecting an event
with a similar name in another host does not establish equivalent behavior.

## Behavioral contracts and protocol versions

AXM versions its manifest schema and resolver with the public package cohort.
Each binding states a required timing boundary, possible effects, delivery
coverage and failure policy. A native binding preserves host-specific meaning.
Implementations repeat the binding IDs exactly once to associate each requirement
with one native command. Separate variants can address different native protocol
versions, profiles, platforms or scopes. The catalog assigns a protocol to each
modeled native route. Its identifier is independent of an installed binary
version, the extension version and the upstream schema revision.

The five shared boundaries follow the
[Agent Plugins 1.1 handler semantics](https://agent-plugins.org/specification).
A new session excludes resume and compaction. Rejection of a submission covers
attachments and withholds its context from later automatic reuse. Call denial
takes precedence over discretionary approval. Approval applies only to the exact
call and expires on rewrite. A completed call includes failures and excludes
pre-dispatch denials. Context goes to the result recipient. A continued root
turn keeps the original response and combines reasons into one further attempt
subject to user control and limits. Native effects such as replacing results or
starting a new turn retain separate names.

Schema examples in the fixture tests track the upstream handler protocol
independently. Supporting a later protocol would require a native route that
preserves process isolation, payloads, priority, failure, storage and safe
withdrawal. Wire examples alone cannot establish this. AXM does not run a
dispatcher or infer semantics from filenames.

One resolver checks every requirement against a single event and mechanism.
Known conflicts exclude the whole candidate. Multiple eligible choices are
ambiguous. Unknown variant constraints block selection even alongside a valid
alternative. Unknown interpreter availability can remain visible on a unique
ordinary registration. Complete coverage, prevention on failure and discretionary
approval require matching runtime evidence from the preceding 90 days.
The reviewer supplies an evaluation date, version and profile. Static discovery
reports possible routes with their conditions and never supplies live evidence.
Registration, process fixture receipts and observed native delivery remain
independent.

## Extension, configuration, and activation

One immutable extension version can contain several identified native implementations
sharing resources. An implementation declares its host protocol and identified
bindings. The same resolver evaluates those bindings for projection and
inspection. A host's generic Hook capability does not establish compatibility
with a particular extension version. Missing or ambiguous implementations and
unsupported required behavior block the affected mutation closure.

Consumer configuration belongs to desired workspace state, separate from
package content and accepted resolution. Explicit values override publisher
defaults; secret inputs remain symbolic environment references. A Pack member's
source-less configuration changes its preferences without creating a direct
acquisition route. Extension updates are checked against the effective consumer
values before activation.

Native configuration is derived output. Hooks do not contribute instruction
regions: model guidance cannot preserve executable effects or enforcement.
Project and user activation use their respective native locations. Authoring
and native import create inactive extensions so that creating or converting
executable content does not also activate it.

## Declaration authority and coexistence

All active Hooks reached through the effective desired graph contribute to a
physical target. Registration selection, update, duplicate handling, retention,
disable and explicit uninstall follow
[native declaration authority](../workspace/managed-file-ownership.md#native-declaration-authority).
Selected direct runtime invocations identify the package's exact canonical
script root. AXM emits no ownership property. Unrelated commands, groups and
settings remain outside the declaration's authority. Several configured readers
share a write only when their complete native renderings and grammars agree.

Preview uses the same selection and validation without executing package code
or writing state. Removing intent alone retains registrations and may leave
execution active. Canonical package deletion refuses retained executable
references rather than leaving broken commands.

## Evidence and inspection

Registration currency, fixture execution, and native invocation answer
different questions. A current registration establishes what AXM wrote, not
whether the host loaded or invoked it. Unknown runtime, host-version, profile,
or trust prerequisites remain qualifications rather than verified support.

Fixture execution requires an explicit command. It uses bounded input, output,
and duration and records package and configuration identity, selected fixtures,
scope, execution platform, observed results, and limitations. Raw process output
is excluded from receipts. This execution is not sandboxed and does not prove
host enforcement or event coverage.

Inspection retains missing, invalid, historical, and stale evidence as distinct
facts. Content, effective configuration, scope, and known execution-platform
changes invalidate matching receipts. Even a matching receipt is historical:
runtime environment values and native host prerequisites have not been
reverified. Plans, inventory, and installed-state inspection carry the same
structured implementation, binding, configuration-provenance, and evidence
facts; human rendering does not infer them from a prose reason.

## Native interchange

Native import preserves original registrations and creates an inactive extension
with source provenance. Imported effects remain unresolved until author review.
Enabling that copy can cause duplicate execution.
Export uses the projection serializer for an explicitly selected implementation
and creates a new destination containing its scripts, declared resources, native
definitions, and package provenance. Exported registrations carry no AXM
ownership and assume execution from the bundle root.

The interchange subset requires self-contained command resources. It refuses
unsupported native fields, shell expressions, escaping dependencies, private
consumer configuration, and occupied export destinations. It does not infer
dependencies by executing scripts or convert arbitrary plugin environments.
The [Hook command reference](../../../apps/cli/help/topics/hooks.md) owns the
supported inputs and commands.

## Verification boundaries

The [specification catalog](../../../specification/specifications.md) identifies the
owning contract, lifecycle, configuration, authoring, fixture-execution, and
interchange obligations. Filesystem evidence covers pure preview, ownership,
coexistence, source preservation, and convergent reconciliation. Explicit
process tests cover fixture execution and receipts. Native-host exercises are
separate evidence: serializer or fixture tests cannot establish host invocation.

### Command exercises on 2026-12-21

Nineteen Linux x86-64 probes used installed Claude Code 2.1.354 in print mode
with user settings and Codex CLI 0.179.0 in ephemeral read-only exec mode with
managed hooks. Fresh isolated homes and workspaces, cleared environments and
loopback-only networking kept the probes independent of existing projects and
credentials. A local provider returned scripted event streams. The handlers
observed foreground root-agent calls.

| Probe                                                     | Observation in both profiles                                                                                              |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Startup and submission                                    | Session context reached the provider. A blocked prompt made zero model requests. SessionEnd still arrived.                |
| Successful read                                           | PreToolUse and PostToolUse arrived. Claude supplied Read with file_path. Codex exposed exec_command as Bash with command. |
| Denial, competing allow and denial, or exit 2             | Each prevented the read and PostToolUse. The denial reason reached the next model request. Both competing handlers ran.   |
| Exit 1, invalid permission decision or one-second timeout | The read proceeded and its result reached the next model request.                                                         |
| Stop requesting another attempt                           | One more request carried the reason. The next Stop had stop_hook_active set. There was no second UserPromptSubmit event.  |

A separate unreviewed Codex user file produced zero handler calls. The app
server showed the corresponding user registration as untrusted.

Six further runs exercised registrations generated by AXM from one Hook extension
for both agents. Claude loaded the project settings directly. Codex loaded
identical generated bytes mounted read-only as managed settings, which leaves
project trust unverified. Each host ran one matching command and skipped a
second nonmatching registration. A rewritten Read path on Claude and Bash
command on Codex reached PostToolUse and the provider received only the
replacement content. Child-only reads in a general-purpose Claude agent and a
default Codex agent produced SubagentStart, PreToolUse, PostToolUse and
SubagentStop with agent ID and type. Concurrent root reads omitted those fields.

These examples establish behavior only for the exercised commands, versions
and profiles. They do not establish delivery on resume, complete coverage or
enforcement under other policies.
