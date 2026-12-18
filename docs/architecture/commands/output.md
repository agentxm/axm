---
type: Architecture
status: stable
description: Human and machine output responsibilities, channel boundaries, and contract authority.
depends-on:
  - ../principles.md
  - ../decisions/cli-output-view-model-and-terminal-ownership.md
  - ../decisions/cli-live-event-contract.md
  - ../decisions/cli-ledger-grammar-and-application-owned-prompts.md
---

# CLI output

Human terminal output and machine output are separate product surfaces built
from the same operation result. Neither is a serialization of the other.

## Responsibilities

This document explains the responsibilities of the output components and
routes to their executable contracts.

## Non-responsibilities

It does not inventory commands, fields, schemas, event variants, or renderer
APIs. Effect schemas and the command-output contract register retain their
declared interface authority. Executable specifications own observable
obligations; command help and ordinary tests explain or witness them.

[CLI help](help.md) owns discovery and the relationship among root help,
command help, topics, and contextual navigation. This document owns how those
surfaces use human and machine output channels, not how help requests resolve.
[Terminal design](terminal-design.md) owns how the human document is chosen
and painted, and [Interaction](interaction.md) owns when a prompt may open.

## Results and progress

A feature supplies structured data and a lazy human view. Machine mode
encodes that data directly through its schema. A human view composes text
and width-aware lines. Effect CLI formats command help and runs questions.

Plan-family commands use the [workspace execution](../workspace/execution.md)
result for review, completion, exit status and telemetry. Readiness and
proposed changes answer different questions. A preview can have many ready
units and no proposed changes. Counts partition top-level units once.
Additional changed extension members are counted separately by identity,
so a shared dependency contributes once. A committed count includes only
work that survived settlement. Human output can collapse routine rows while
machine results retain their evidence.

Commands with an independent result contract, such as publication, project
their own domain evidence alongside the execution outcome. Queries and
bounded checks retain their own result types. Completing a read, download
or check is sufficient to report progress and says nothing about a durable
workspace change.

Long operations publish the [lifecycle stream](../decisions/cli-live-event-contract.md).
The human observer selects meaningful transitions for stderr. Routine work
can finish without progress output. Normal, verbose and debug output can
show a transient task or bounded static observations on a capable stderr terminal.
Redirecting stdout alone leaves that feedback available. Quiet mode, CI,
dumb terminals and redirected stderr suppress timed activity. Human verbose
adds phase detail. Raw request debug logs require human debug mode.
Machine log thresholds and lifecycle delivery remain independent of human
sampling. The authoritative result follows the lossless subscribers' drain
and stands alone on stdout.

## Channel boundaries

The binding channel-separation obligations are the executable output
specifications `cli/machine-errors-use-the-stable-envelope`,
`cli/machine-mode-never-prompts`, and `cli/exit-codes-match-published-reference`
in the
[specification catalog](../../../specifications/catalog.md), together with
their process-boundary end-to-end evidence; the separation below projects
them. This document explains how the output components realize those
obligations.

- Human stdout presents the command's primary result. A result ledger prints
  there whole, so it stands alone when stdout is piped. Lint findings are
  lint's primary result, so human lint output writes its findings ledger to
  stdout, not stderr, and `axm lint > findings.txt` captures them.
- Machine stdout emits one complete schema-backed document for a successful
  non-streaming invocation.
- Diagnostics, progress, warnings, and logs use stderr and never corrupt the
  primary stdout result. Machine progress on stderr is the encoded lifecycle
  event, one event per line, in the order core published it; the executable
  specification `cli/machine-progress-events-follow-the-lifecycle-schema` owns
  that contract and `cli/long-running-operations-emit-lifecycle-events` owns
  which operations must publish.
- `--quiet` suppresses routine progress and successful-unit detail. It retains
  the requested result or value, required review and external-action
  instructions, and actionable failures: affected identity, available reason,
  state disposition, safe request identifier, and applicable recovery. A quiet
  wait has its static instructions and no live countdown. An allowed required
  question remains operable.
- Unexpected failure still produces a stable machine error envelope while
  retaining diagnostics on stderr. Recognized errors may add a schema-backed
  `problem` discriminant whose fields expose structured facts beyond the stable
  category, title, and detail. Unsupported workspace lockfile versions use
  this field to report the lockfile path, observed version, supported version,
  and `older` or `newer` direction.

The invocation holds Effect Stdio, terminal capabilities and delivery state.
Each destination has its own width and color policy. Stderr writes serialize
with questions so a diagnostic cannot overwrite a choice. Acknowledged writes
preserve delivery failures through process exit, including credential output.
Views never write to process streams or reconstruct machine data from text.

Ordinary results share one typed completion decision across the stdout envelope,
lifecycle settlement, semantic telemetry, and exit. Operation mode and outcome
remain separate from the command verdict and the subject's health. A completed
negative query is still completed; an indeterminate remote effect remains
indeterminate. Output delivery failure may supersede the process exit without
rewriting already settled effects. Pre-operation errors, formatter documents,
credential delivery, raw content, and external documents retain their declared
special contracts.

Ordinary machine JSON is minified and ends with a newline. Feature owners remove
repeated declarations and identical evidence at the document boundary, preserving
actual observations, audiences, ownership, phases, exceptions, and complete
selected rows. Result-local references resolve within that captured document.
Human views consume these same facts and present a direct answer. They do not
require readers to reconstruct ownership or parse labels to learn source and
version transitions.

Reference size budgets constrain representative workloads, including bulk
inspection and restoration. They are not truncation limits on exact authored
content, full schemas, arbitrary selected sets, or archive paths. Output size,
token counts, task success, and elapsed time are separate evidence dimensions.

A redirected stream receives plain text at natural width. The executable
specification `cli/non-tty-output-is-plain-and-unpadded` owns that property.
The terminal can add styling and interactive prompt controls. Retained progress and
settled results use ordinary lines in either case.

Workspace mutations report the plan and artifacts AXM applied locally. A
Registry administration command instead reports the authoritative remote
transition: its target, before and after state, disposition, and resulting
revision. A remote-only transition is not represented as a local workspace
plan because it creates no local artifact.

## Contract authority

Each command declares its modes and effects through its capabilities. Help
and schema discovery read those declarations from the command tree.
`apps/cli/src/machine-output-contracts.ts` assigns each command path a result
family, output policy, completion owner, and progress behavior.

The same Effect schemas encode payloads for stdout and define the published
fields of `result`. For example, a plan reports `mode` and `outcome` in the
envelope. The plan payload schema omits both fields. A query can still use
`outcome` inside its result when that field describes the requested data.
Coverage checks that every registered path has exactly one classification.
Process checks validate actual stdout against the schemas discovered from the
built CLI and check result, lifecycle, and exit agreement. Executable
specifications own the required scenarios; command tests witness them.
Formatter help, version, usage errors, and
explicit raw credential output retain their own contracts.

The executable specifications `cli/output-preserves-committed-history`,
`cli/results-stand-alone-on-stdout`, and `cli/quiet-keeps-actionable-results`
own the cross-cutting human promises. Layout and existing machine, approval,
credential, failure, and recovery specifications continue to own their
respective obligations.

Contract changes follow the executable specification
`system/process/pre-launch-changes-stay-coherent`, in the
[specification catalog](../../../specifications/catalog.md).
Before public launch, a change updates the canonical schema, affected producers
and consumers, specifications, fixtures, and generated artifacts together.

Human wording and layout can change independently of the machine schema. The
typed human document is not a wire format, and machine output is not derived
from it. Exact fields and observable output obligations remain with their
executable authorities.

## Launch contract

At public launch, the machine contract freezes stdout document shapes and
documented payload enums, stderr event types and payloads, error codes, and
their exit-code mapping. Breaking changes require a new version of the affected
contract family, expressed as `<family>-v<N>`; the CLI release number does not
identify a machine contract.

The ordinary `result-envelope-v1` contract is detected by shape and adds no
top-level contract key. Plan, publish, release verification
(`release-verification-v1`), Registry transition, and upgrade results declare
their payload family under `result.contract`. Knowledge queries declare
`query.contract: "knowledge-query-v1"`; discovery capabilities declare
`capabilities.contract: "knowledge-discovery-capabilities-v1"` and refer to the
query contract with `queryContract`.

Error-envelope `code`, plan `failure.category`, and release verification
assessment `failure.category` retain snake_case as a
deliberate exception to kebab-case CLI enums. Registry `problemCode` remains
unchanged; the CLI does not translate its spelling.

Diagnostic-record contents are implementation-owned, unfrozen support
artifacts, including when embedded under `result.record` or exported as a
standalone file. They have no `diagnostic-record-v1` discriminator. Automation
uses the public failure envelope's error code, recovery suggestions, and
optional `diagnosticId`; internal failure and operation vocabulary stays in the
local record and telemetry. Record review and export retain their existing
authorization and exact-content checks.

## Interaction

Preview, confirmation, execution, and rendering refer to one operation
candidate. Machine mode never prompts (the executable specification
`cli/machine-mode-never-prompts` owns the obligation); the conditions under
which a prompt may open belong to [Interaction](interaction.md). Cancellation,
blocked work, partial progress, rollback, and
interruption remain distinct outcomes when the underlying operation
distinguishes them.

For closure-based operations, human and machine results identify each closure
as applied, no-op, blocked, failed, or rolled back. Overall nonzero exit status
means the complete request did not converge; it does not imply that no
independent closure committed.

## Command authoring

Ordinary handlers call `emitResult(value, schema, () => humanDoc)`. The human
factory is pure and lazy, so machine mode never builds or executes a human
view. A final human document contains the facts needed when stdout is captured
alone. Credential delivery keeps its specialized acknowledged-write path;
raw content keeps the route's exact-byte and sanitization contract.

Use `withLiveOperation` around observed work, preserving the core lifecycle
stream and its drain-before-result boundary. Publish domain phases where the
work happens; do not create fake units to obtain a spinner. A completed read,
download, or verification is finished work, not evidence that an extension was
installed. The typed domain result owns the verdict. Its completion adapter
supplies the decision used by both lifecycle and result emission; presentation
does not infer effects from labels, item success counts, or operation mode.

Use `writeNote` for context and diagnostics and `writeInstruction` for
required action. Use `ask` with an Effect prompt or `waitForHandoff` for an
external action. Always print required review content before a question.

Keep process streams, raw terminal input and control sequences out of
handlers. Register the command's output and lifecycle decisions, connect
representative scenarios to tests and verify interactions in a pseudo-terminal.
