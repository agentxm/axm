# Machine output

Failure documents carry the optional `diagnosticId` when available. The ID identifies the same local record as human output and any
consent-controlled remote report. See `axm help diagnostics` to review or export
the local evidence.

Pass `--json` to receive one complete machine-readable document on stdout.
Warnings, errors, suggestions, and lifecycle progress use one JSON object per
line (NDJSON) on stderr. Human text never shares the machine stdout channel.

Capture the channels separately:

```bash
axm login --wait-for-human 300 --json >result.json 2>progress.jsonl
status=$?
jq . result.json
jq -c . progress.jsonl
```

Ordinary machine documents are minified JSON followed by one newline. Parse
stdout as one document and stderr one JSON object per line. Authored raw content
and external document formats retain their own delivery contracts. Combined terminal capture is not a JSONL stream, and
independent pipes do not establish a total ordering. Login settles its operation
and drains progress before invoking its final stdout writer.

## Stability

At public launch, stdout shapes, documented payload enums, stderr event types
and payloads, error codes, and exit-code mappings freeze. A breaking change
requires a new affected contract-family version; consumers do not infer the
contract from the CLI release number. `result-envelope-v1` is detected by shape
and adds no top-level contract key. Result payloads declare their family under
`result.contract`, including `plan-result-v4`, `publish-result-v3`,
`release-verification-v1`, `registry-transition-v1`, and
`upgrade-assessment-v1`. Knowledge queries use
`query.contract: "knowledge-query-v1"`; capabilities use
`capabilities.contract: "knowledge-discovery-capabilities-v1"` and
`queryContract` to refer to the query contract.

Diagnostic-record contents remain unfrozen support artifacts, including
`result.record` and exported files. They carry no `diagnostic-record-v1`
discriminator. Automation relies on the failure envelope's error code, recovery
suggestions, and optional `diagnosticId`.

## Operation results

Every ordinary operation result uses the `result-envelope-v1` envelope:

```json
{ "ok": true, "mode": "query", "outcome": "completed", "result": {} }
```

`ok` agrees with process success. `mode` is `query`, `preview`, or `apply`.
`outcome` describes what happened to the operation: `completed`, `previewed`,
`applied`, `no-op`, `partial`, `blocked`, `failed`, `cancelled`, or `interrupted`.
Authentication can report `pending-human`; publication and executable replacement
can report `indeterminate` when a dispatched effect's settlement is unknown.
A negative assessment can complete with `ok: false`; completion does not mean
that the inspected subject is healthy or that remote coverage was complete.

The command-specific payload lives under `result`. Collections retain their
selected rows, counts, cursors, and coverage there. Optional concise `summary`,
producer-owned `suggestions`, and permitted diagnostics accompany the result.
Identical operation mode/outcome fields are not duplicated inside the payload;
family-specific statuses and meanings remain. For example, a publication no-op
may contain an item with `action: "skip"` and `status: "success"` because the
selected version already exists. The operation says `outcome: "no-op"` directly.

`--json` is explicit and noninteractive. Piping does not switch formats.
`--verbose` expands human output and permitted redacted diagnostics; `--debug`
also permits diagnostic causes and stacks. Neither changes domain-result
completeness. `--quiet` suppresses routine progress while retaining the result
and actionable failures.

## Dependency discovery

For `axm discover --json`, `totalDetected` counts dependency observations after
grouping equivalent locations. `count` counts packages with candidates.
`candidateCount` includes unresolved recommendations. Always check
`coverage.local`, `coverage.community`, `diagnostics` and `registryAvailable`
before interpreting zero matches. Community coverage can be `not-requested`.

Read each candidate's `source`, `embedded`, `recommended`, `official` and
`attestedBy` independently. A null value means unconfirmed evidence. A bare
Skill can have `nativeName` without a `ref`. `packageVersionInRange` appears
only with extension-side evidence. `resolved` records identification. Check the
`reason` and `conflicts` and use a supplied `previews` argument vector to
inspect one choice. The preview checks acquisition and destination policy.
See `axm schema discover` and `axm help package-extensions`.

## Offline output discovery

Ordinary command help includes its output class, modes and effects, result
meanings, and exact schema invocation. Focused discovery is optional:

```sh
axm schema publish
axm schema publish --field 'result.execution.outcomes[].status'
axm schema skills show --json
```

The default is a concise human outline. `--field` traverses declared stdout
properties with dotted names and `[]` for array elements, preserving relevant
alternatives, required/optional fields, nulls, and literals/enums. Dynamic maps
are described at their map field; arbitrary data keys are not field queries.
Unknown fields return `not_found` with bounded nearby suggestions.

`--json` emits a standalone JSON Schema document directly on stdout. It validates
the complete stdout value, including ordinary success and operation-failure
results, generic errors, and formatter documents. With `--field`, it validates
the selected value instead. The `x-axm-command`, `x-axm-validates`, and optional
`x-axm-field` annotations identify that scope. Only reachable definitions are
included; recursive references remain local and require no network fetch.
`axm schema schema --json` describes schema-document delivery with a finite
local contract rather than recursively embedding generated exports.

Discovery needs no target arguments, credentials, or workspace and invokes no
target handler. Credential-export commands describe their plain-only contract
in human output and refuse JSON schema export with a usage error. An external
schema unavailable in the installed bundle is reported explicitly without
fetching it. Formatter/group commands export their formatter contract.

`axm help machine-output-schema` remains the aggregate developer/export artifact.
Its `x-axm-routes` entries reference complete stdout schemas. Schema topics keep
the existing topic-first help behavior; `axm help skills` still reads the skills
topic. `axm help <schema-topic> --json` places the parsed schema under
`result.schema`, while `axm schema <command-path> --json` emits it directly.
Diagnostic-record contents remain unfrozen even when a schema describes them.

## Workspace results

Workspace mutation payloads use `result.contract: "plan-result-v4"`.
Each unit of work is one semantic closure that settles independently:
committed closures stand even when a later closure fails, a failed closure
rolls back only itself, and mixed commits and failures report `partial` at
exit 1. `result.atomicity` names the `declared` and `applied` class —
`closure-atomic` or `non-rollbackable`. Unit states are `planned`, `ready`,
`committed`, `unchanged`, `failed`, `rolled-back`, `blocked`, `skipped`,
`cancelled`, or `interrupted`; a unit of a failed or interrupted closure also
carries a `disposition` of `restored`, `retained`, `untouched`, or `unknown`.
`result.interruption.disposition` uses the same vocabulary; `untouched`
means that no work was attempted before termination.
An `interrupted` unit was started but its settlement was not observed —
started work is never reported as not attempted. Inspect `result.counts`,
unit dispositions, and `result.recovery.retained` when recovering a partial
or interrupted result. `result.recovery.entries[]` relates each preserved
`recoveryPath` to its `originalPath` and identifies a `retired-entry` or
`snapshot`. A foreign edit can prevent restoration; preserved recovery data
does not mean that AXM overwrote that edit.

Read `result.units[].proposal` for the reviewed intent and `state` for
readiness or settlement. In preview, `result.proposalCounts.changing` sums
`created`, `updated` and `removed`. A `ready` unit can have an `unchanged`,
`skipped`, `not-applicable` or `unknown` proposal. Proposal counts partition
ready units. See `result.counts.blocked` and `result.counts.failed` for
work that could not proceed. After apply, `result.counts.committed`
counts surviving commits. `result.changedMemberCount` counts distinct
additional changed extension members separately from top-level units.

A release-age exception is the policy route that lets a release through
before it reaches the minimum age: a declared `minimumReleaseAgeExclude`
entry or the one-shot `--ignore-release-age`. A bypass is the record of one
release evaluated under an exception. `bypassCause` names the route
(`exclude` or `ignore-flag`) and `exceptionScope` names the settings scope
of a declared entry.

`result.releaseAgeBypasses[].admission` distinguishes a policy evaluation
(`evaluated`), a proposed new release (`proposed`) and a newly accepted
release (`admitted`). The bypass count includes evaluations of releases
the workspace already accepts.

For `axm update`, `unchanged` means the selected resolution and intent need
no change. Neither that result nor the absence of
`agentOutputStatuses` certifies package integrity or agent health. Use
`axm check` for diagnostics and `axm sync --preview --fail-on-change --json`
for a convergence assertion.

General update and reinstall plans exclude inline MCP connections from
operation units and counts. Naming an inline connection explicitly with
`axm mcps update <name>` yields guidance without changing that connection.

After an applied update, a unit or pack member artifact whose extension moved
from `previousVersion` to `version` and has a root `CHANGELOG.md` carries
`changelog.path`, the file's workspace path, and `changelog.versions`, the
versions in that range with entries in the file, in the file's order and empty
when none has one. Entry text is never included; read the file at `changelog.path`.
Previews carry no `changelog`. Adding an optional field like this one does not
change `plan-result-v4`.

In targeted update results, `effects.managedOutputs` describes the expected
effect on agent files and configuration. Source switches report their
`managedOutputs` separately from changes to the selected source.
`axm check` returns the inspection evidence in `managedOutputs`.

For a replacement, `ready` means the planning checks passed. A Registry
release digest cannot establish the permissions of the files inside the
archive. Apply compares the staged files with the installed copies and
refuses to widen permissions. Handle that conflict even after a successful preview.
A preview that proposes changes and found nothing blocking lists the command
that applies them as its first suggestion.

A repeat install that previously repaired an edited or partial package now
reports `conflict`. Check the error document's `code`, or the plan's
`result.failure.code` and `result.units[].error.code` where present.
Stop retries for that package and preserve the affected directory. See
`axm help workspace-state` for recovery.

`result.nativeLocations[]` describes each physical ownership unit, with a
structured `address` for an entry, whole file, key path, or managed region.
Each record has a result-local `id` and evidence `phase`. Subjects and plan
artifacts refer to it through `nativeLocationRefs`; references resolve within
the same captured document. It separates path aliases, configured consumers,
potential readers, policy reasons, ownership evidence, mechanism, change state,
and availability evidence. `result.nativeReaderDeclarations[]` declares the
ordered `potentialReaders` and their shared `availabilityDefault`. A native
record links to that declaration through `readerDeclarationRef`, while its
`availability.observations` retains actual observations. Absence establishes neither
availability nor unavailability.
`result.nativeLocationCounts` counts units, physical files or directories,
and distinct configured consumers separately. Two agents sharing one file do
not mean two physical writes. `changed`, `retained`, `blocked`, and
`unverified` count unit states. Rolled-back or unsettled units do not retain
planned claims of committed native changes. Native MCP and Hook units use
`ownership: "declared"` and `proof: "effective-native-declaration"`; that is current
authorization, not historical ownership. Hook addresses identify the settings key
and selected canonical script roots. `retained` does not mean execution stopped.
A Rules or Knowledge region uses `proof: "planned-instruction-target"`: the
region sits in the instruction file the selected scope's settings plan.
Instruction copies use `recorded-instruction-copy` (a recorded managed output)
or `identical-instruction-copy` (an unrecorded copy whose bytes equal the
render), and Subagent files use `declared-native-path`. When AXM keeps a
whole-file output instead of deleting it, the step warning says why: it was
modified since AXM last wrote it, or AXM has no record of writing it.

A plan step's `artifact.targets[]` and `artifact.managedRegions[]` carry an
optional `lastWrite` when a planned rewrite or removal replaces existing bytes:
`matches` (unchanged since AXM last wrote them), `modified` (edited since), or
`unrecorded` (AXM has no record of writing them). It compares against the
`output` digest recorded in `axm.lock`, is informational, and never
decides currency. Human output marks a `modified` target "(modified since last
write)".

Root and typed lists share an inventory envelope with `filter`, `items[]`,
`count`, `totalCount`, and `managementCounts`. When AXM observes native
locations, `nativeLocationCounts.unverifiedItems` counts entries without
native location references, excluding packs. Root lifecycle filters also
include assessment `coverage`. Counts describe the
selected items. Type and agent filters apply before `totalCount` and assessment
`coverage` are computed. The lifecycle filter then narrows the reported items.

Inventory items carry identity, scope, management, presence, activation,
source, and separate configured/observed agent sets. Ordinary listing does not
perform detailed native inspection. `management` is `direct`, `pack`,
`leftover`, `undeclared`, or `unmanaged`. Counts use these same keys.
An extension declared directly and supplied by a pack counts once as
`direct`. Its `packOrigins` still identify the packs that include it.
Discriminated source objects preserve acquisition authority and locator
separately from local names. Explicit remote filters retain assessment coverage.

In list and show, `agents.configured` and `agents.observed` each contain
distinct agent IDs. In list, `--agent` selects matching items and retains both
complete sets for each match. Use native location records for physical evidence.
For MCP connections, `show` separates configuration validity, the
`outputCheck` against the agent's settings, and runtime readiness.
A match can still require the user to sign in. The `runtime` value
`not-checked` means AXM did not run the server.
In list, `installed: null` means presence is unknown. An inspection with
`state: "not-requested"` makes no claim about native health.

For Registry rows in `list --outdated`, `assessment.state` distinguishes
`available`, `held` and `unknown`. `selectedVersion` identifies the permitted
choice when one exists. `holdback.version` and `holdback.eligibleAt` explain
a newer release under minimum age, even when another version is available.
`latestStable` describes visible stable publication before constraints and
age policy. An exception describes the selection policy. Only an operation
can admit the release. For Git branches, `changed` compares the
accepted and advertised commits. The package files may be identical. Tags
and commits stay pinned. This check reads remote refs without a checkout.

`axm show <identity>`, type-specific `show`, `show --path <path>`, and `show --all`
return `requests`, selected `items`, supporting identities, a canonical
`nativeLocations` table, shared `nativeReaderDeclarations`, observation diagnostics,
and coverage. Each item answers
editing authority, desired reachability, accepted resolution, observed presence,
retention, native placement, and runtime coverage directly. Multiple requests
retain their input order and individual resolution/code; a missing or ambiguous
selection never discards resolved siblings. Unknown facts remain explicit.

`agentOutputStatuses` describes the output AXM plans or observes for each agent.
Each entry includes `agentId`, `outcome`, `reasonCode`, and `reason`. Standalone
entries include `extensionType` and `name`. In `axm show`, the enclosing item
supplies the extension identity.
Outcomes are `projected`, `current`, `not-applicable`, `unsupported`, `blocked`,
or `failed`. `reasonCode` uses `AgentOutputReasonCodeSchema`, exported by
`axm.sh/runtime` with `AgentOutputStatusSchema`. Feature-specific hook and
runtime evidence remains alongside those common facts. Native-unit addresses
are structured objects. Consumers never parse internal encoded map keys.

Native file readback establishes what was written. An agent's runtime may
select a different configuration, so its availability remains `unverified`
unless there is separate evidence of that selection. Preview describes the
planned native locations without claiming that application occurred.

`axm sync --preview --fail-on-change --json` retains the ordinary preview
step details but returns `ok: false`, `result.divergence: true`, and exit 1
when the plan contains changes. A converged workspace returns a `no-op`
result and exit 0. Planning or validation failures retain their normal error
or failed-plan contract.

`axm view <extension> <field> --json` places the selected scalar or array directly
under `result`. `axm token show` never returns a secret in a JSON document:
`--json` is a usage error before any credential is read. Use `--plain` to write
only the token to stdout.

Stderr error events use `{type: "error", code, message}`. Their `code` uses
the same `ErrorCode` vocabulary as envelope codes and plan failure categories;
`axm help exit-codes` pairs these strings with process exits. The additional
stderr-only code `interrupted` requires `signal: "SIGINT" | "SIGTERM"`.
Other error codes carry no signal. Error events have no `reason` field.

Published-extension Registry mutations use `result.contract:
"registry-transition-v1"`. `action` identifies yank, unyank, deprecate,
undeprecate, archive, unarchive, visibility-set, or visibility-reconcile.
`fqn` is the unversioned extension identity; an exact release uses a separate
`version`. The Registry supplies the acknowledged `before`, `after`,
`disposition` (`changed` or `already-current`), and `revision`. These writes
always report `restorable: false`.

Before/after state follows the action: archival and deprecation carry nullable
publisher guidance, visibility carries public/private values, and a single
version carries its yank state. An all-available yank carries the available
version collection before and after the atomic write, plus `affectedVersions`.
It does not affect future publication.

Publish results are discriminated by `result.contract: "publish-result-v3"`.
They separate `selection.decisions`, the authoritative `publicationSet`, and
`execution.outcomes`. A failed item identifies an operation that actually
failed and carries a typed `cause`; a blocked item was not attempted and names
its causal item or finding through `blockedBy`. Counts are derived from those
outcomes, so blocked items never increment `failed`.

An interrupted publish still emits one complete document, with
`result.interruption.signal` and per-item evidenced states: a recorded
response keeps its `success` or `failed` status, an upload that was
dispatched with no recorded response reports `status: "unknown"` with
`reason: "interrupted"` — the registry may have committed the version — and
work the interruption prevented stays `pending`. AXM never auto-retries the
replay-unsafe upload; the recovery command verifies before it re-runs.

After a post-preflight partial publication or an interruption,
`result.recovery.cmd` is a credential-free generic `axm publish` command over
only the failed, indeterminate, or interrupted items and their blocked
dependents. `result.recovery.remainingItems[]` names that exact
continuation set, while `blockedDependents[]` identifies the subset that was
not attempted. The command verifies byte-identical versions created by an
earlier attempt and retries versions that remain absent. A rejected preflight
has findings and corrective suggestions instead of a partial-publication
recovery command.

An upload failure's `cause` includes a stable error `class`, `retryable`, and,
when a Registry request policy ran, `attemptCount`, `maxAttempts`,
`attemptsExhausted`, and `retryStoppedBy`. Retry stop reasons are
`attempt-limit`, `deadline`, or `replay-unsafe`. `requestId`, `responseStatus`,
and `problemCode` are included when the Registry supplied them. Opaque response
bodies are not included. Automation should use these fields rather than matching
error messages.

`axm verify` results declare `result.contract: "release-verification-v1"`.
They name the Registry that answered and how it was selected, keep each request
in `selection.requests`, and list each distinct release once with the requests
that named it. Each release reports `presence`, `identity`, and `archive` with
coverage separate from conclusion, plus the observed Registry facts and any
caller-supplied expectation with its source. An assessment's
`failure.category` uses the same `ErrorCode` vocabulary as envelope codes and
plan failure categories. A publish result's reported
statuses are input, not observations. The result is a query: when
`verdict.reasons` is not empty, it still completes with `outcome: "completed"`,
`ok: false`, and exit 1. A failure that leaves no Registry observation
emits the ordinary error document instead of a verdict.

In `axm list --json` and `axm mcps list --json`, counts describe inventory
entries. Each local MCP connection has a `localName` and a `source` object.
Two aliases of one extension count as two connections. Use the source to
identify the shared extension.

- Package-backed connections carry `installed` and either a Registry
  `resolution` with exact version and integrity or `null`.
- Inline connections have `source.kind: "inline"` and `management: "direct"`.
  They omit `installed`, `version` and `resolution`. `configurationPresent` is
  `true` when AXM observed a native entry, `false` when none was found, or
  `null` when presence is unknown. Presence alone does not establish that
  the entry matches the declaration or that the server is running.
  For inline connections, `show` omits `mcp.sourceVersionLocked` and marks
  package checks as inapplicable.

Built-in formatter help/version, schema exports, external-standard documents,
and credential delivery follow their declared special contracts:

`axm help --json` returns topic index entries with `name`, `description`, and
`kind`. `axm help <topic> --json` returns either
`{topic, kind: "markdown", content}` or
`{topic, kind: "json-schema", schema}`. A schema is a JSON object, so consumers
do not parse an escaped JSON string. Human schema help still prints raw JSON.
`axm help <command-path> --json` delegates to formatter help without an envelope.

```json
{
  "type": "help",
  "description": "Manage agent extensions",
  "usage": "axm <subcommand> [flags]",
  "flags": []
}
```

```json
{ "type": "version", "name": "axm", "version": "1.2.3" }
```

## Errors

Expected errors and defects retain the fixed stdout envelope, both before and
after an operation starts. Generic errors do not invent `result`, `mode`, or
`outcome` fields:

```json
{
  "ok": false,
  "code": "auth",
  "title": "Unauthorized",
  "detail": "Credentials were rejected, are invalid, or expired."
}
```

Recognized failures may also include an optional schema-backed `problem`
object. For example, an unsupported lockfile version reports facts without
requiring message parsing:

```json
{
  "ok": false,
  "code": "validation",
  "title": "Unsupported workspace lockfile version",
  "detail": "Workspace lockfile at /workspace/axm.lock declares version 2, but this AXM supports version 1. This workspace requires a newer AXM.",
  "problem": {
    "code": "workspace-lockfile-version-unsupported",
    "path": "/workspace/axm.lock",
    "observedVersion": 2,
    "supportedVersion": 1,
    "direction": "newer"
  },
  "suggestions": [
    {
      "description": "Upgrade AXM before accessing this workspace.",
      "cmd": "axm upgrade"
    }
  ]
}
```

The Registry problems are `registry-source-unknown` — a default or named
Registry source no settings configure, with its `name`, the selecting `scope`
(`explicit`, `project`, `user`, or `built-in`), and the `settingsPath` that
selected it — and `registry-operation-unsupported` — an operation the selected
Registry's transport does not implement, such as signing in to or deprecating on
a file Registry, with the `operation`, the canonical `endpoint`, and its
`transport`.
Neither sends a request or changes any state.

The matching stderr stream ends with an event such as:

```json
{
  "type": "error",
  "code": "auth",
  "message": "Credentials were rejected, are invalid, or expired."
}
```

The required fields are `ok: false`, `code`, `title`, and `detail`. The only
optional error-envelope fields are:

- `diagnosticId`: the optional ID of retained local support evidence;
- `cause[]`: redacted cause-chain entries under `--verbose` or `--debug` only,
  with `_tag`, `message`, and optional `code`; `stack` appears only under
  `--debug`. Only this shape is frozen; tags, messages, and stacks are unfrozen
  diagnostic content. Messages contain human text or the cause tag rather than
  serialized object fields;
- `problem`: schema-backed details for a recognized problem, discriminated by
  its `code`;
- `metadata.request`: Registry `service`, `url`, and optional `method`;
- `metadata.response`: numeric `status` and optional `requestId`,
  `problemCode`, and redacted `body`;
- `metadata.requestPolicy`: `retryable`, `attemptCount`, `maxAttempts`,
  `exhausted`, `replaySafety`, and optional `stoppedBy`;
- `status: "pending-human"`, `retryable`, and `blockedOn: "human"`: the command is waiting for a person and can resume;
- `action`: an `open-url` action; human handoffs include `purpose`,
  `requestRef`, `registryUrl`, `url`, `expiresAt`, `intervalSeconds`, and
  `resume`, with `fallbackUrl` and `code` for device sign-in; and
- `suggestions[]`: typed recovery actions with a description and optional
  command or URL.

Exit 4 with `code: "auth"` means supplied or stored credentials were rejected,
invalid, or expired. Missing credentials or a sign-in/authorization flow that
needs a person uses exit 13 with `code: "auth_required"` and
`blockedOn: "human"`. Expired and denied pending flows use
`auth_expired`/exit 14 and `auth_denied`/exit 15 respectively.

Normal, verbose, and debug error surfaces redact credentials from metadata,
response bodies, causes, stacks, URLs, suggestions, and telemetry.

Device sign-in uses `axm login --device-code --json` to start or re-emit the
matching pending request. A pending handoff returns `ok: false`,
`mode: "apply"`, `outcome: "pending-human"`, and exit 13, with the handoff facts
inside `result`; it does not claim that credentials were stored. `axm login --wait-for-human 300 --json` starts or reuses that request, shows the handoff on stderr, waits up to
300 seconds (never past the code's expiry), saves the credentials, and returns
one final document. A wait that ends first returns the pending action with
`code: "timeout"` and exit 16, and the request stays resumable; expiry and
denial are terminal. A bounded wait always uses device-code sign-in, with or
without `--device-code`. The `action` uses `purpose: "login"` and
includes both the complete browser link and the clean fallback URL and code.
Keep the same Registry. `--restart` explicitly replaces a pending sign-in;
repeating initiation does not.

Publishing requires you to be signed in. A signed-out `axm publish` reports
`code: "auth_required"` with exit 13 and creates nothing on the Registry; sign
in and publish again:

```sh
axm login
axm publish @acme/skills/review --json
```

Interactive Registry writes open the verification page and retry once after
verification. The browser's approval page and the originating command report
different milestones: read the final command result to establish completion.

## Registry request recovery

Every Registry request has a 10-second attempt timeout and a 30-second total
deadline. AXM may make at most three attempts for replay-safe reads, using
capped exponential backoff with jitter. A `Retry-After` response header, or
typed `retryAfterSeconds` guidance on a 429 or 503 response, can extend that
backoff only when the next attempt still fits inside the total deadline.

AXM does not automatically retry a Registry mutation unless the request has a
Registry-supported idempotency key that makes exact replay safe. Cancellation
interrupts an active request or retry delay immediately. After retries are
exhausted, automation receives one final error envelope and nonzero exit. Its
`metadata.requestPolicy` records whether the failure remains retryable, the
attempt and policy bounds, whether recovery was exhausted, the stop reason,
and the request's replay-safety class. Use those typed fields with the stable
`code`, request metadata, response request ID, and problem code for
diagnostics. Debug stderr records attempt evidence without changing the stdout
contract.

## Stderr events

The public `MachineEventSchema` from `axm.sh/runtime` decodes the closed set
of five NDJSON event types. Each event has the fields below:

| `type`        | Payload fields                                                                     |
| ------------- | ---------------------------------------------------------------------------------- |
| `progress`    | `event`: one lifecycle event described below                                       |
| `log`         | `level`: `info`, `warn`, or `error`; `message`: string                             |
| `error`       | `code`: an error code; `message`: string; `signal` required only for `interrupted` |
| `suggestion`  | `description`: string; optional `cmd` and `url`: strings                           |
| `instruction` | `message`: string                                                                  |

## Progress events

Every long-running operation publishes its lifecycle to stderr as it happens,
one event per line, wrapped in the `progress` envelope:

```json
{
  "type": "progress",
  "event": {
    "_tag": "UnitStarted",
    "seq": 4,
    "atMs": 1756900000123,
    "unitId": "skill:code-review",
    "label": "code-review",
    "index": 0,
    "total": 2
  }
}
```

Envelope documents use `type`; kernel lifecycle unions and diagnostic
`cause[]` entries use `_tag`. AXM preserves the kernel event discriminator.

`event` is one typed lifecycle event discriminated by `_tag`:
`OperationStarted` (`operationId`, `name`, `mode`), `PhaseStarted` (`phase`:
`resolution`, `planning`, `preview`, `confirmation`, `validation`,
`acquisition`, `apply`, `verification`, or `restoration`), `UnitStarted` and `UnitResolved` (`unitId`, `label`, `index`,
optional `total`). Each unit result carries its `proposal` and `state`.
A successful observation reports `completed`. A resolved event can carry a
`failure` with the `category` and `detail` its producer settled with when that
state is `failed` or `blocked`. Other events include `UnitProgress`
(`unitId`, `done`, optional `total`, `unit` of `bytes`, `files`, or `items`, and
optional `attempt` with `n` and `of` when retrying),
`Waiting` and `WaitEnded` (`subject`, with the waiting event's `blockingClass`
and `detail`), and `OperationSettled` (`outcome`). Events carry identifiers,
labels, counts, states, and the producer's own category and detail for a unit
that did not settle — never presentation wording: a consumer words every event
itself, and a failure detail is redacted before it is published, exactly as the
error envelope's is.

The published lifecycle enum values, in schema order, are:

| Field                      | Values                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `OperationStarted.mode`    | `query`, `preview`, `apply`                                                                                                                |
| `PhaseStarted.phase`       | `resolution`, `planning`, `preview`, `confirmation`, `validation`, `acquisition`, `apply`, `verification`, `restoration`                   |
| `OperationSettled.outcome` | `previewed`, `applied`, `no-op`, `partial`, `failed`, `blocked`, `cancelled`, `interrupted`, `completed`, `pending-human`, `indeterminate` |

Read-only operations use `mode: "query"` and settle successfully as `completed`.
Mutation plans use `preview` or `apply`; their plan-result mode and outcomes
retain the mutation vocabulary described above.

Within one operation `seq` increases strictly from 1 and `atMs` is wall-clock
milliseconds. Exactly one `OperationSettled` event ends the operation, and it
is written before the stdout result document. `--quiet` suppresses progress
events and nothing else on stderr.

## Blocking classes

A blocked plan or unit names a `BlockingClass`. The closed vocabulary and
terminal exit mapping are:

| Class                | Exit                           |
| -------------------- | ------------------------------ |
| `approval-required`  | 2                              |
| `override-required`  | 2                              |
| `precondition-unmet` | cause                          |
| `dependency-failed`  | cause                          |
| `dependency-cycle`   | 6                              |
| `stale-candidate`    | 6                              |
| `policy-excluded`    | 6                              |
| `resource-conflict`  | 6                              |
| `external-blocked`   | Waiting only; no terminal exit |
| `human-required`     | Waiting only; no terminal exit |
| `operation-aborted`  | cause                          |

`cause` means the error code carried by `blocking.causeCode`, then the
operation failure's category, or exit 1 if neither is supplied. See
`axm help exit-codes` for the error-code mapping. `external-blocked` and
`human-required` describe a live `Waiting` event; the eventual settlement
supplies the terminal outcome and exit.

## Consumption

- Parse the entire stdout buffer once; ordinary `--json` is not a result stream.
- Parse each non-empty stderr line independently as JSON.
- Structurally validate stdout: formatter documents have `type: "help"` or
  `type: "version"`; ordinary result documents own `result`; expected errors
  own `ok: false`, `code`, `title`, and `detail` without `result`.
- In JavaScript and TypeScript clients, decode with
  `MachineOutputDocumentSchema` and branch with
  `detectMachineOutputDocumentKind` from `axm.sh/runtime`.
- The four document kinds are `result-envelope-v1`, `error-envelope-v1`,
  `help-document-v1`, and `version-document-v1`.
- Branch on `ok` or the process exit code for ordinary results and errors; they
  agree.
- Read every ordinary command payload from `result`.

Future streaming results require a separate explicit mode and contract.

Error-envelope `code` and plan `failure.category` retain snake_case as a
deliberate exception to kebab-case CLI enums. Registry `problemCode` is
preserved unchanged.
