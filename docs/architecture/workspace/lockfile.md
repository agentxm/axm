---
type: Architecture
status: stable
description: Authority, reproducibility, projection currency, and failure boundaries of the AXM lockfile.
depends-on:
  - ./overview.md
  - ./sources.md
  - ./execution.md
---

# Lockfile

Project-root `axm.lock` is AXM's generated, committed authority for
accepted external resolutions and their source identities, and the record of
projection generation currency and last-written digests. User scope keeps the same
authority in `~/.axm/workspace/axm.lock`. It is a reproducible-resolution snapshot
used by planning, materialization, update, reinstall, and cleanup.

Settings establish desired roots and activation. Workspace-authored manifests
supply authored Pack dependencies; matching accepted Pack rows supply acquired
Pack dependencies. A lock row alone never creates a desired root (the specification
`cli/lock-state-never-creates-reachability` in the
[specification catalog](../../../specification/specifications.md) owns the
obligation).

## Responsibilities

Each external resolution row records enough immutable identity to distinguish
the accepted content from another result at the same mutable source:

- a Registry version, extension-archive integrity, and publisher binding;
- a software Package URL with its observed release and selected tree integrity,
- a Git commit and tree identity; or
- a path content identity.

The current strict version is version 1 of `axm.lock`, a TOML document. Each
`[[package]]` record describes one retained package once: its `id`, the
self-describing `source` locator, the immutable resolved snapshot, and the
integrity of the complete retained tree. The `id` is the retained directory's
source address, computed by the same function that places the directory, so a
record and its directory cannot disagree; reading recomputes it from `source`
and refuses a mismatch. Per-kind binding tables bind a selected extension's
declared `name`, its Git revision `spec` when there is one, and its component
paths to that record. Record ids identify stable source boundaries; revisions
and artifact digests identify the accepted snapshot separately. The
[TOML lockfile decision](../decisions/toml-lockfile-with-labeled-records.md)
records why the file has this shape.

AXM writes the whole file in one canonical layout: a `#:schema` header,
`version`, the records sorted by `id`, the `[skills]` table, the MCP rows, the
remaining binding tables, the projection tables, and any `[tool.<name>]`
tables, with keys and rows in code-point order. Identical accepted state yields
identical bytes on every machine. Simple bindings remain inline; bindings with
components use standard binding and component subtables. Formatting and
comments may change on the next write.

`[tool.<name>]` tables belong to other tools and never influence installation.
The TOML 1.0 parser carries them separately from AXM's resolution model, retaining
scalar kinds, signed 64-bit integers, binary64 floats including negative zero,
and temporal precision and offsets. Writers read the latest tool data under the
write lock and refuse replacement if they cannot preserve it faithfully.

The retained directory follows the actual source address, as described in
[canonical extension content](overview.md#canonical-extension-content).
Neither a local alias nor the selected extension kind changes that directory.
Several Skills, MCP connections, or co-located native extension kinds can share
one package without duplicating its payload or accepted snapshot. A selection
never activates its unselected siblings.

Registry locators record the Registry URL; their resolution records version,
archive integrity, and publisher binding. Git locators record clone URL and
selected package boundary; their resolution records commit and tree. Local
locators distinguish project-relative and absolute filesystem coordinates.
HTTP locators preserve the logical URL, source kind, selected index entry, and
accepted artifact manifest needed for exact replay. Configured Registry names
and version constraints remain desired-state input rather than package identity.

Binding tables are keyed by workspace extension name. MCP selections are
`[[mcp]]` rows identified by package and declared name, independently of local
connection names, which settings own. These bindings refer to the same package
record when their components share its retained boundary.

Exact fields and the strict lockfile version remain executable contracts owned
by schemas and behavior tests. The architectural requirement is that the row
identify one accepted external result and support verification or exact
rematerialization where the source can still reproduce it.

### Embedded content

The dependency key is the route to reopen a direct dependency. Its unversioned
Package URL guards against an alias silently changing identity. The logical
directory selects the retained boundary, which may contain several components.
AXM keeps the software release separate from a component manifest's version.
Only the latter can satisfy a Pack's component constraint.

A verified retained tree survives a software upgrade or removal. Reproduction
requires a fresh read matching the accepted Package URL and tree. This rule
also applies when the provider has no permanent filesystem location. Sync
cannot infer acceptance from installed software if the lock is missing.

### Accepted-resolution inventory

`axm lock export --format cyclonedx` exports one strictly decoded lock snapshot
as deterministic CycloneDX 1.6 JSON. The export does not consult settings,
installed manifests, Registry credentials, or current network metadata. It
neither changes the lock nor repairs incompatible state. An empty lock yields
an empty inventory; an absent lock is a refusal.

Each retained package becomes one component, with its selected component
bindings recorded separately from local aliases. Registry packages use generic
Package URLs: the namespace contains the owner and extension kind, the name
identifies the package, the version is exact, and `repository_url` distinguishes
Registry authorities. Archive SHA-512 SRI becomes standard hexadecimal SHA-512;
Git object IDs and AXM tree integrity retain their own named properties.
Publisher bindings remain Registry assertions. The `axm:software-purl`
property identifies the software supplying embedded content. It confers no
Registry standing on a component.

Recorded Pack declarations contribute dependency edges only when their source
authority and selected bindings identify one accepted package unambiguously.
Unresolved declarations remain explicit properties. Export never resolves a
range, invents direct roots, or promotes companion-package recommendations to
dependencies. Overall dependency coverage is incomplete: authored and inline
content, host runtimes, nested executable dependencies, remote implementations,
and unrecorded license information remain outside the inventory.

Projection currency, tool tables, timestamps, and random identifiers do not
affect export bytes. Source URLs containing user information, query parameters,
or fragments are refused. Absolute local paths and file Registry locations use
distinct document-local identifiers with an explicit redaction notice; those
identifiers do not establish identity across documents. Package names can still be private information; export writes
locally to stdout and has no upload path. Neither the inventory nor a locked
checksum establishes independent origin, active installation, or safety.

### Projection currency

The optional projection tables record, per projection kind (`rules`,
`knowledge`, `instructions`, `subagents`), a `contract` version in
`[projections.<kind>]` and one table per unit at
`[projections.<kind>.units."<path>"]`, keyed by its scope-relative path:
optional `gen`, the input-only generation digest, and
`output`, the digest of the bytes AXM last wrote. Keys are sorted by code point;
absolute or escaping paths are rejected on read. A changed `contract` strips `gen` from
that kind's rows and keeps `output`, so the units are stale but their deletion
evidence survives. Rows are written by every command that writes the
projection and withdrawn with the unit, inside the same closure, and a failed
transition restores them exactly. The
[managed-file ownership](managed-file-ownership.md#projection-currency) record
owns how currency and the deletion guard use them.

Deleting the lockfile drops the rows; the next sync records identical whole
files, blocks differing ones until an explicit replace, and rewrites each region
once.

A satisfying accepted resolution remains stable during install and sync. `update` owns
advancement. A desired external extension without a row may resolve once and
atomically establish one; AXM never infers a row from installed bytes, obsolete
state, or prior command history.

## Non-responsibilities

The lockfile does not:

- express direct membership, activation, direct constraints, or workspace capability
  configuration;
- create roots or retain otherwise unreachable content (the
  specification
  `cli/lock-state-never-creates-reachability` owns the obligation);
- establish authorship or ownership of agent-native output, including through
  projection rows, which are currency and deletion evidence only;
- prove that canonical content or a managed output is currently present;
- record command history, completion timestamps, or source-free realization;
- serve as an append-only audit log; or
- authorize overwrite or removal without the applicable declaration or scoped
  ownership authority.

An acquired Pack row records its complete dependency declarations, including
version ranges and explicit Registry authorities, alongside its manifest version
and semantic content identity. A configured Pack that matches that row derives
its dependency edges from this declaration even when installed files are absent
or changed. Git and path rows retain the source root used by inherited members.
Selected member bindings remain in their own per-kind tables. Updating a package
advances every selected binding to that package together, including disabled
selections and members reached through multiple Packs. An owning Pack at a
different package boundary retains its accepted resolution. Inline MCP definitions,
workspace-authored content, and bundled content have no artificial external-
resolution rows.

A package remains retained while any selected binding or desired direct or Pack
route requires it. Explicit uninstall withdraws only the selected native units
and unused binding. Reachability changes alone retain native MCP and Hook
registrations. Package deletion refuses while retained native registrations
reference its code; the caller must explicitly clean those references before
releasing the last package consumer.

## Planning and materialization

Desired state supplies the need and constraint; source resolution supplies an
eligible result; verification establishes immutable identity; and the lockfile
records the accepted result. Copying data among these surfaces does not transfer
their authority. Acquired Pack manifests are verified against the proposed
declaration before publication. The declaration's semantic hash also detects
inconsistent lock metadata; it is not a signature or an authenticity guarantee.

An explicit update may advance a shared package within durable intent. It
reacquires that package once and validates every retained selection before
publication. A missing component blocks the whole package transition.

Queries and stable planning phases share captured configuration, accepted rows,
desired evaluation, and observations. Graph knowledge and observed content health
remain separate: inventory still discovers local and unmanaged content, and
physical checks still govern projection and deletion. A new query, apply-time
validation, or an observation after a write or rollback acquires a fresh view.
Persistence writers always read current authoritative state.

## Installed package recovery

After [interruption recovery](execution.md#interruption-and-recovery), the
accepted package directory is the unit of recovery for every extension kind.
One package can supply several components and aliases. A missing manifest
says nothing about the safety of replacing its siblings.

- **Intact.** Reuse the accepted tree. Sync can repair a missing managed
  output independently. Explicit reinstall may reacquire and verify the
  same locked snapshot.
- **Directory absent.** A repeat install or sync can restore only the locked
  package and component selections. If the source cannot reproduce that
  snapshot, the affected work stops.
- **Present but inconsistent, partial, or unsafe.** Preserve it and report
  a conflict for work that depends on it. A matching digest alone cannot
  prove safe permissions, link counts, or destination ownership. Unreadable
  paths and dangling links never establish absence.

Drift transfers no authorship. Update and reinstall grant no authority to
discard uncertain contents. After the owner preserves the entire affected
directory elsewhere, sync can restore the locked package to the vacant path.

## Invalid and incompatible state

Missing, malformed, or incompatible authoritative lock state is consequential.
Read-only commands may report it, but no command reconstructs accepted
resolution from other metadata, installed content, or Pack-member maps.

AXM accepts only the current strict lockfile version. There are no dual readers,
automatic migration or cleanup, aliases, or downgrade mode.

Every ordinary workspace-loading command validates a present lockfile during
workspace construction, before command-specific reads, planning, Registry
access, or mutation. No override flag bypasses this authority gate. IO, TOML
parse, schema decode, and unsupported-version failures remain distinct so the
diagnosis names the path and a recovery appropriate to the observed state.

The generated JSON Schema exposes structural and lexical constraints to editors,
including immutable identifier formats and binding names. It does not validate
the accepted-resolution graph, Pack declaration consistency, domain-parser
semantics, or TOML scalar fidelity. CLI validation owns these checks and rejects
duplicate dependency names before constructing a Pack's dependency map.

An unsupported positive-integer `version` is newer than the running AXM. The
diagnosis reports the observed and supported versions, and machine output
carries those same facts in a structured problem. The only safe route is to
upgrade AXM; the CLI does not suggest `axm init`, restoration, removal, or
downgrade. This diagnosis also wins when a known current-scope lockfile is
newer but current settings are absent.

A workspace without a lockfile re-accepts desired intent through fresh
resolution rather than migration: preserve unproven acquired content outside
prospective destination paths, preview, and apply only after reviewing the
preview. A workspace containing only workspace-authored content may correctly
finish with no lockfile. AXM neither reads nor migrates the superseded YAML
lockfile, `axm-lock.yaml`.

## Persistence and failure

An external materialization and its lock-row change belong to the same semantic
mutation closure. Settings, lock state, canonical content, and owned outputs
needed for that closure commit together or a handled failure rolls the closure
back. There is no post-success receipt-maintenance phase or receipt-write
failure mode.

Under the workspace mutation lock, AXM revalidates the lock preimage and every
other material authoritative input. A stale plan performs no writes. The
lockfile publishes the whole canonical document through atomic replacement,
carrying forward unrelated rows and `[tool.<name>]` tables.

## Specifications

The whole-surface workspace specifications own the lockfile's boundary
obligations: `cli/lock-state-never-creates-reachability`,
`cli/invalid-workspace-state-gates-operations`, and
`cli/sync/reaccepts-desired-state-without-a-lockfile`.
`cli/sync/preserves-configuration-and-resolutions` and
`cli/update/advances-resolution-within-intent` own stable resolution and
update-only advancement; the
[specification catalog](../../../specification/specifications.md) links each requirement to its source. Exact
fields, the strict lockfile version, and source-class fixtures remain executable
contracts owned by schemas and the implementation's internal tests.
