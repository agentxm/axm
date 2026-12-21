---
type: Architecture
status: stable
description: The shared fact, plan, closure, and mutation boundaries used by AXM workspace operations.
depends-on:
  - ../principles.md
  - ./overview.md
  - ./invariants.md
  - ../decisions/closure-atomicity-and-recovery.md
---

# Workspace execution

AXM observes a workspace through a coherent phase-bounded view and changes it through
semantic mutation closures. This keeps command handlers from developing
incompatible views of settings, accepted lock state, canonical content, inline
configuration, ownership, and managed outputs.

## Responsibilities

This document owns the structural relationship among invariant facts, read
models, plans, semantic closures, locks, transactions, interruption recovery,
and projection adapters.

## Non-responsibilities

This document does not define desired-state semantics, command behavior,
settings or lockfile fields, individual recovery scenarios, or transaction
algorithms. Those belong to the relevant architecture documents, schemas,
tests, and code. It does not promise rollback of remote Registry effects.

## Observation and fact boundaries

Project workspace construction first loads project and user settings under the
documented missing-file semantics and validates every present source. This
shared prerequisite completes before AXM creates an operation snapshot or
derives facts, desired state, plans, closures, previews, inspection results, or
mutation candidates. A settings failure produces only its bounded diagnostic;
the selected operation does not begin and no workspace state changes.

The workspace read model is cached observation, inventory, and diagnostic
context. It reports what exists without inferring desired membership,
installation, Pack reachability, accepted resolution, or ownership from names,
paths, bytes, or historical state.
The inventory takes its `leftover` classification from the install-root observation, whose reachability verdict comes from the desired-state graph; it never infers that verdict from path containment.

A dedicated invariant-fact capability composes:

- the desired-state graph derived from settings and authored manifests;
- authoritative accepted-resolution state from the lockfile;
- canonical-content observations and source authority; and
- adapter-owned observations of agent-native and workspace-native units.

Lint and sync consume the same intrinsic facts. Sync may add live operational
evidence such as source availability or acquisition failure; that evidence does
not become a lint predicate.

Native location resolution captures a finite set of entry and referent facts
for each read phase. Shared ancestor observations belong to that capture and
cannot outlive it. Projection owners join those physical facts with their
reader, representation and ownership rules; lint consumes those same owner
observations. Acquisition, candidate revalidation and final readback take fresh
captures in the selected filesystem view. Captured location facts are not write
authority: containment, physical-boundary admission and restoration still read
live state.

After construction succeeds, each stable query or planning phase uses one
valid settings-backed view. It shares document captures, desired evaluation,
accepted-entry joins, install-root inventory and required native inspections.
Writers retain fresh persistence reads. Any observation after a settings, lock,
canonical or projected-state write acquires a new view, including within the
same closure and after rollback. Views are not shared across concurrent closures.
Sharing is lazy reuse within a bounded phase, not an atomic filesystem snapshot.
Typed failures, absence, directory membership and decoded documents belong to
that phase as much as successful reads do. Read options and reader semantics
remain part of an observation's identity. Text decoding shares the captured
bytes; callers receive independent mutable buffers and directory arrays.

The document owner supplies pending accepted-resolution facts during a closure.
Those logical facts do not prove that a persisted lockfile exists or is valid.
A physical mutation through the observation port or a logical document update
ends sharing immediately, before the mutation begins.
A phase ends when its query or preparation returns, including failure. A reader
retained by a prepared operation must then obtain live facts; it cannot extend
the lifetime of the completed phase's observations. A no-op decision and final
post-write verification each start a fresh phase. Selected native verification
uses the selected canonical facts and the complete desired contributor graph,
without rebuilding display inventory for every other installed extension.

Diagnostics may tolerate later invalid workspace state to describe
it, but planning preserves the distinction among missing, invalid, unsupported,
and valid inputs. Closure-local isolation begins at this post-construction
boundary; it does not substitute for an unavailable settings prerequisite.

### Execution owns observation lifetime

A feature enters an ordinary workspace query or a stable preparation and asks
the owning reader for the facts its decision uses. Nested compatible readers
share work, including concurrent requests for the same input. Their identity
includes the selected workspace, filesystem and path services, the reader's
policy, and the input to the decision. A staged query therefore reads the
selected index. A directory or Registry operation that needs no workspace facts
can run without opening a workspace query.

An invocation selects its Registry on first demand. When that demand occurs
inside a compatible working-tree query, Registry selection and the workspace
catalog use the same strict project and user documents and source precedence.
The invocation keeps its selected Registry. A later workspace query observes
edits. A Registry command can read those two documents without initializing a
workspace. Staged data and proposed first-use settings have separate authority.

`axm init` admits the requested scope before constructing workspace readers.
Preview, completion of instruction settings, and its report use the selected
workspace's ordinary readers. A write acquires the initialization lock and
reads persisted settings again there. An explicitly selected publication source
uses live package bytes during preparation and independently rebuilds the
distribution before upload.

Preparation can acquire resources that application still needs, such as a
downloaded archive. Its caller owns their lifetime across preview and settlement.
Reusable observations expire when preparation ends. Admission under the lock
obtains independent evidence, and final verification reads the postcondition
that the closure promised. Neither a cached digest nor an inspection of a
native file grants permission to write it. External execution and publication
retain their own integrity checks where AXM cannot roll back the effect.

## Planning and semantic closures

Planning, network acquisition, preview, and confirmation occur before AXM takes
the workspace mutation lock. Preview, rendering, confirmation, structured
output, and application refer to the same candidate rather than rebuilding it
independently.

The feature planner compares the requested intent with observed state.
Each runnable step carries the proposed change on its artifact or states the
proposal directly. A verification can be ready with an unchanged resolution.
An inline declaration can be outside the scope of an update. If a write
depends on a later observation, the planner can leave its effect unknown.
Only positive evidence of creation, replacement or removal contributes to
a proposed change count.

The kernel binds these decisions to the prepared candidate. It projects the
same units into the review, approval request and interruption journal. Neither
the review nor the approval port receives executable steps. The executor
checks admission and revalidates the candidate before mutation. Each
successful step returns an observed artifact or an explicit disposition.
The closure keeps the proposal alongside that result, including when a
different member already performed a shared write. The operation outcome
follows from the surviving commits, failures and operation-level decisions.
[CLI output](../commands/output.md) describes how consumers use these facts.

A semantic mutation closure is the smallest unit whose postcondition must hold
together. Work joins one closure through:

- desired reachability relationships;
- combined desired, lock, and canonical-content postconditions;
- a shared native ownership unit; or
- an invariant that requires joint validation.

Physical co-location in a settings file, lockfile, or native file does not by
itself merge otherwise independent closures. Cleanup that requires every
desired route to be known is a separate maintenance closure and does not run
while an active Pack's routes are unresolved. A problem confined to one
identified extension blocks that extension's closure alone, and an aggregate
unit renders only when the contributor set for its own extension type is
complete.

Contributors to one aggregate ownership unit share that unit and therefore join
one closure. An operation touching several of them plans one write of the unit
from the complete contributor set rather than one write per contributor, so no
two steps in a mutation write the same unit and no intermediate state renders a
subset.

### External execution and current Registry access

An execution candidate includes review facts for externally sourced Hook and
MCP registrations: exact package content, target agents, selected execution or
transport declarations, and symbolic input references. Review compares full
internal configuration before redacting display. An active package content
change remains consequential when its command string is unchanged.

First exposure, enablement, changed execution, and restoration of missing
registrations require interactive acceptance or the invocation-scoped
`--accept-execution-changes` policy. Generic preapproval and warning overrides
do not satisfy this policy. The acknowledgment never satisfies separate
interactive publisher consent or overrides invalid content, denied Registry
access, or stale-candidate checks. An unchanged present registration and pure
withdrawal do not create this risk. The lock is shared resolution authority,
not a machine's durable execution approval record.

Registry eligibility is a separate preflight over the exact sources acquired
or newly exposed, including retained contributors to rewritten shared outputs.
The Registry client uses exact-resolution metadata for publisher binding and
archive HEAD for content authorization, lifecycle, and matching integrity. A
metadata response alone cannot authorize paid or private content. The same
validation protects warm archive-cache reuse. Requests deduplicate within one
preflight and repeat after confirmation before apply; no permission is stored
in the lock or content cache. A denied source prevents its semantic closure
from running, under the plan's existing failure and atomicity policy.

Local inspection and inventory export require no Registry access. A genuine
no-op, authored-only change, or pure withdrawal does not require new content
eligibility. Enforcement occurs at AXM mutation boundaries: a later Registry
hold can race the last check, and AXM does not revoke bytes already present or
stop running agents. Host permissions, external executable resolution, and
remote service behavior remain host responsibilities. Checksums, publisher
bindings, and authorized uploads do not establish independently verified build
provenance; this boundary adds no release signature or attestation verifier.

## Mutation boundary

During one CLI operation, AXM assumes other processes leave the filesystem
entries it reads or writes unchanged, including directory entries and symlinks.
A preview and a later apply are separate operations. Files can change between
them, so apply validates the selected inputs and destinations under the lock.
AXM's own writes can also invalidate earlier observations. If a later step
fails, the transaction owns rollback of the changes made by that closure.

Application takes one atomic process lock for the selected AXM workspace
scope. AXM refreshes the lock while its owner runs and a later mutation
reclaims it after abrupt process death.

Workspace authority and physical write boundaries answer different questions.
Two workspaces can have independent settings and lock state while reaching the
same native file through aliases or external roots. Their workspace locks
therefore cannot alone prevent one transaction from overwriting another's
output or restoring an obsolete preimage over it.

Active transactions also claim their physical boundaries in a stable namespace
under the operating-system account's home. Environment-selected user scopes,
native roots, and temporary directories cannot move that coordination boundary.
A short admission lock serializes claim publication and retirement, rejecting
equal boundaries and ancestor/descendant overlaps with another active
transaction. Disjoint transactions continue their business writes concurrently.
An invocation holds its claims through postcondition validation and rollback.
A conflict discovered as later targets are protected fails the closure and
restores eligible earlier writes; admission does not promise advance knowledge
of every target the closure will touch.

Claims describe a transient write window and confer no ownership of native
content. They record no desired membership, accepted resolution, or projection
currency. The existing lock implementation supplies lease liveness and
stale-owner recovery. Missing or uncertain coordination evidence cannot justify
displacing a live owner. Normal settlement removes active metadata; an empty
stable runtime directory may remain.

Coordination requires a writable operating-system account home shared by the
participating processes. Under Node, AXM reads that home from the account
database. A Bun executable re-executes its own binary with `HOME` and
`USERPROFILE` cleared, so the runtime's operating-system lookup answers instead
of the environment. An unavailable or invalid account lookup refuses mutation;
environment-selected home paths cannot substitute for account identity.
Coordination excludes separate accounts, hosts, or containers
without that shared namespace, and does not detect historical claims by
sequential, otherwise undiscoverable owners. Existing bounded workspace-root
authority checks still apply. These locks coordinate AXM processes. If AXM
observes a conflict with another writer, the validation and restoration rules
below govern the outcome.

Under the lock, AXM revalidates every material authoritative input and target
preimage used by the plan. A stale plan performs no writes, and no override flag
bypasses the check (the executable specification
`cli/force-bypasses-only-named-policies` in the
[specification catalog](../../../specifications/catalog.md) owns the force
boundary).

All production settings and lock changes pass through the shared semantic
mutation boundary. Settings, authoritative lock state, canonical extension
content, and owned outputs needed by one closure commit together. A handled
failure rolls back that closure without undoing independent closures already
committed.

Restoration compares the current state with AXM's expected postimage before
replacing it. Foreign edits and additions survive a failed closure. When they
prevent complete restoration, the result reports the affected original paths
and retained recovery paths instead of claiming an exact rollback.

File publishers establish the intended bytes and file identity before recording
a completed mutation. Settlement checks the complete live file against that
witness before granting rollback authority. An intervening edit or replacement
therefore remains foreign state even when it occurs between publication and
recording. Atomic replacement uses the staged file's identity; native writers
that must retain insertion-receipt identity keep the existing entry. Directory,
symlink, and removal operations retain their distinct boundary rules; this file
witness is not a transaction over the whole filesystem.

Authoritative files publish through atomic replacement. Canonical directories
publish as complete directories rather than partially populated destinations.
Read-modify-write adapters validate their independently owned entry or region
and preserve all surrounding content, owned and unowned. A region writer
appends an absent region at the end of the file and, after rendering, re-reads
the result: the write proceeds only when exactly the intended region with the
intended body is found, so a body that would break the fences is refused rather
than written.

Projection currency and retention answer separate questions. A generated
document can remain current after a legitimate body rewrite when its
authoritative inputs and the generation recorded in the lockfile have not
changed. Projection rows change in the same closure as the bytes they describe
and restore exactly when it rolls back. A closure that
promises to retain that document also checks that its observed content survives
the transition. Reconciliation carries temporary owner-unit fingerprints
through the existing transaction to final validation, without publishing them
or treating them as deletion authority. Region and keyed-entry fingerprints
exclude unrelated siblings so an authorized sibling update can still commit.
Instruction propagation preserves entry routing; the managed region owners
separately verify their content. Membership retention uses the resulting
consumer set and excludes routes explicitly planned for retirement.
Changed units follow their owner's expected postimage. A foreign change to an
untouched retained unit fails validation while preserving the foreign bytes;
only AXM's actual writes enter rollback snapshots.

## Interruption and recovery

Abrupt process termination must not tear an authoritative file, publish an
incomplete canonical directory, or lose workspace-authored or unowned content.
The next mutation acquires the workspace lock, resolves owned transient state,
then evaluates its requested transition. AXM restores validity; it does not
promise to finish, resume, or roll back the interrupted command.

File placement communicates transient ownership and lifetime. Bounded local
[insertion receipts](managed-file-ownership.md#insertion-receipts) separately
prove container cleanup; they carry no command intent or workspace authority.

| State                                     | Placement and lifecycle                                                                                                                      |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Durable project workspace authority       | Root `axm.json`, `axm.lock`, authored roots, and `agent_extensions/`                                                                         |
| Durable user workspace authority          | `~/.axm/workspace/{axm.json,axm.lock,agent_extensions/}`                                                                                     |
| Project-local scratch                     | Unique children of `.axm/tmp/`; the workspace mutex is `.axm/tmp/workspace-transition.lock`                                                  |
| Active physical-boundary claims           | OS account home’s `.axm-runtime/physical-boundaries/`; invocation leases and active metadata retire after settlement or stale-owner recovery |
| Invocation scratch and rollback snapshots | Uniquely prefixed directories in the operating-system temporary directory                                                                    |
| Native filesystem capability probes       | Unique children of the existing native root; each observation owns and retires its own probe without creating shared scratch parents         |
| Atomic single-file publication            | Exact `<target>.tmp.<unique>` siblings, swept only by that target's writer                                                                   |
| Atomic canonical-directory publication    | Exact `<canonical>.axm-staging` and `<canonical>.axm-backup` siblings                                                                        |
| Native insertion cleanup evidence         | Selected workspace runtime directory's `projection-containers.json`; removed when its last receipt is retired                                |
| Performance-only cache                    | The platform cache directory, including Registry archives and update-check state                                                             |
| Restricted application state              | `~/.axm/`, including pending login, file credentials, install metadata, and `bin/axm`                                                        |

Extension creation, import, fork, install, and replacement all populate and
validate the complete sibling staging tree before a same-parent rename makes it
canonical. On the next mutation, backup without canonical restores the prior
tree; backup with canonical is superseded; stale staging is discarded. Recovery
recognizes only these exact owned sibling names and preserves all unrelated
content. Unique scratch children allow concurrent operations without deleting
one another's work, and an empty `.axm/tmp/` is removed after its last owner
finishes.

## Projection adapters

Adapters translate canonical extension content or authoritative inline
configuration into agent-native outputs. Workspace-surface writers do the same
for shared outputs such as instruction files. Each adapter owns observation,
serialization, and the authority of its smallest independently mutable unit.
Native MCP and Hook adapters use [declaration authority](managed-file-ownership.md#native-declaration-authority);
file artifacts retain durable ownership evidence. Neither determines workspace
intent, resolution, or canonical authority.

File-artifact adapters distinguish missing, incomplete, stale, obsolete,
divergent, unowned collision, and ambiguous ownership. AXM creates, restores,
or removes only their proven owned units. Unowned or ambiguous units are preserved and block only
their affected closure.

An adapter receives the complete contributor set its unit requires from shared
planning; it does not derive membership from settings, lock state, canonical
content, or the unit's current content. When the desired-state graph cannot be
resolved completely, the write is blocked and the unit is left as it stands
rather than rewritten from partial knowledge.

An operation's postcondition is established by reading back the units it
claimed to change, as [projection facts](invariants.md#projection-facts)
require. Completing the canonical, settings, and lock work for an extension is
not evidence that its outputs exist or are correct.

## Structural enforcement

Every ownership unit is declared once in a shared unit registry: its target,
whether it carries one contributor or many, and its membership rule. That one
declaration drives planning, reconciliation, projection facts, and the
conformance suite. Render inputs carrying a complete contributor set are
constructed only by shared planning code from the desired-state graph, so an
adapter that could enumerate its own membership has no write path.

Code-package boundaries, workspace service interfaces, plan contracts,
transaction and atomic-publication tests, adapter conformance, and interruption
E2E enforce these relationships. Prose preserves their responsibility without
freezing current symbol names.
