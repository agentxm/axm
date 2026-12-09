# Inspect an operation with local tracing

Use local traces when designing, developing, or troubleshooting a CLI operation
to locate elapsed time, physical work, reuse, and waits. Capture one invocation,
retrieve its exact trace, and check completeness before drawing a conclusion.
[Known limits](#known-limits) lists what tracing does not yet establish. Source
instrumentation and a successful retrieval do not establish complete coverage
of an operation.

Tracing variables are internal development controls, classified in the
[environment reference](../../apps/cli/help/topics/environment.md).
Use the [repository task interface](../../docs/guides/repository-task-interface.md)
for prerequisites and verification. Agent command environments set
`NX_TUI=false`, `NX_DEFAULT_OUTPUT_STYLE=static`, and
`NX_TASKS_RUNNER_DYNAMIC_OUTPUT=false`.

## Start or attach to Seq

Install the pinned client with `mise install github:datalust/seqcli`. If Seq
already listens on loopback port 5341, use `pnpm run seq:status`. Otherwise
install Docker with Compose, then run `pnpm run seq:start`. This starts the
pinned image from `tools/seq/compose.yaml`; the UI is <http://127.0.0.1:5341>.
One developer-owned instance serves all worktrees. Starting it accepts Seq's
upstream EULA. The recipe disables authentication and exposes only loopback;
it is for an individual developer's machine. Use an authenticated existing
instance on shared machines.

`pnpm run seq:stop` stops only the Compose-owned instance and retains its data.
Do not use it to stop an independently managed instance. The named volume
retains traces across starts; remove it explicitly only when its data is no
longer needed. Seq's default free-disk reserve is 4 GB: an HTTP health response
alone does not establish ingestion. `pnpm run seq:verify` exports a synthetic
CLI invocation and retrieves its exact trace; a missing trace fails the probe.
It first checks query access, including API-key authentication, before starting
the bounded capture. A fresh authenticated collector can otherwise spend the
short export window initializing its request path. The probe keeps the same
export and shutdown deadlines; setup success is separate from product captures.
The synthetic probe does not verify every product owner.

For authentication, set `AXM_TRACE_API_KEY` for ingestion and
`SEQCLI_CONNECTION_APIKEY` for inspection through your local secret manager.
Keep credentials out of arguments, receipts, and tracked files.
`SEQCLI_CONNECTION_SERVERURL` selects the query connection independently of
`AXM_TRACE_ENDPOINT`, which selects the admitted export endpoint.

## Capture source or compiled execution

Run the operation against a workspace you intend to use: tracing preserves the
command's ordinary effects. For source execution:

```bash
pnpm run trace:run -- list --details
```

The published workflow runs source, preserves the CLI exit status, and prints a
receipt path on stderr. Each run gets a new temporary directory, so concurrent
worktrees have distinct receipts. Default mode retains meaningful operation and
wait spans. Repeated I/O, parsing, hashing and reuse work updates bounded
owner aggregates directly; it does not construct a span for every occurrence.
The aggregates are exported as `axm.work.summary` logs correlated with the
owning span.

Select only the individual work intervals needed for an investigation:

```bash
AXM_TRACE_DETAIL=io,hash pnpm run trace:run -- list --details
AXM_TRACE_DETAIL=io,reuse AXM_TRACE_DETAIL_PHASE=planning pnpm run trace:run -- sync --preview
```

`AXM_TRACE_DETAIL` accepts comma-separated `io`, `parse`, `hash`, `reuse`,
`native`, `cache`, and `render`. Unset or empty selects summary mode. The
optional `AXM_TRACE_DETAIL_PHASE` further restricts detailed spans to a valid
operation phase: `resolution`, `planning`, `preview`, `confirmation`,
`validation`, `acquisition`, `apply`, `verification`, or `restoration`.
It requires at least one selected category. A command need not enter every
phase; unmatched work still contributes to aggregates. Invalid selections,
including the former `1` value, produce a `setup-failed` capture status and
leave the product command running without capture. Aggregate accounting is
independent of which detail categories or phase are selected.

Completed archive directory/member/manifest parsing facts remain aggregate-only,
including in parse detail. Their counts, entry totals, measured duration and
executing owner remain available; an individual primitive interval is not
claimed. Extraction intervals still have spans. Selected detail certifies the
declared retained span set, not a full history of every internal action.

Native Hook settings renders are `axm.render.native` work in the `render`
category: one occurrence per rendered Hook settings document, with its
`axm.format` and an `axm.work.count` equal to the structured edits applied in
that render. A render that leaves the document unchanged counts zero edits.

Each instruction discovery walk is one `axm.observation.instruction-tree`
occurrence in the `reuse` category. Its `axm.work.count` is the number of
directory listings the walk requested, including listings that failed.

For an installed executable, choose a fresh receipt path:

```bash
AXM_TRACE=1 AXM_TRACE_RECEIPT=/tmp/my-new-axm-trace.json axm list --details
```

To inspect the current compiled source on Linux x64, use the owning build target
and its output. Other supported hosts use the filename declared by
[the compiler](../../apps/cli/scripts/compile.ts).

```bash
pnpm exec nx run cli:compile-host
AXM_TRACE=1 AXM_TRACE_RECEIPT=/tmp/my-new-compiled-trace.json apps/cli/dist/host-bin/axm-linux-x64 list --details
```

Keep source and compiled results separate. Record revision, executable hash,
runtime, fixture, cache state, and mode with a performance claim. The source
workflow includes pnpm/Nx output; use the executable's own streams when checking
its machine-output contract.

Receipts use exclusive creation and owner-only permissions; an existing path
is never overwritten. Receipt failures leave product behavior unchanged. A
missing or unfinished receipt is missing diagnostic evidence, even when the
command succeeds.

## Verify and inspect the exact invocation

Use the receipt path printed by capture:

```bash
pnpm -s trace:inspect --receipt /tmp/axm-trace.EXAMPLE/receipt.json
```

The inspector retrieves the exact trace through the pinned Seq client. Stdout
is one compact JSON document, suitable for a shell pipeline or agent tool;
workflow progress goes to stderr. Diagnostic failure returns a bounded JSON
failure with exit status 1. This inspection status is separate from the earlier
product command's exit status.

To compare with independently recorded fixture work and then narrow the result:

```bash
pnpm -s trace:inspect --receipt /tmp/axm-trace.EXAMPLE/receipt.json --expect /tmp/expected-work.json --span-id 0123456789abcdef --max-nodes 100000
```

Replace the example span ID with an ID from this invocation. `--expect` accepts
nonempty `spans` and/or `work` arrays. Span expectations specify `name`, `count`,
and optionally `parentName`; work expectations specify `kind`, optional bounded
`dimensions`, `ownerName` and `ownerAttributes`, and exact counters such as `count`, `requested`, `executed`,
`reused`, `bytes`, `ioBytes`, or `archiveBytes`. Derive these from fixture/server,
filesystem, or process records, never from the trace being tested. The
[inspection schema](../../apps/cli/src/cli-runtime/local-trace-inspection.ts)
owns the complete input/output contract.
Selectors must use admitted attributes actually measured by the owner. An
absent required dimension or owner attribute is unknown and cannot satisfy even
a zero expectation; a measured contradictory selector can exclude a row.
Counters are nonnegative safe integers. Unmeasured metrics remain `null`.

The [versioned receipt](../../apps/cli/src/cli-runtime/local-trace-receipt.ts)
uses `schemaVersion: 2`. It identifies service, trace, root span, mode,
`detailSelection`, and required `commandRoute`, then records `producerComplete`,
`retainedSpanCount`, the sorted span-ID SHA-256, `aggregateEventCount`,
`aggregateEventsSha256`, and diagnostic loss counters. The aggregate digest
covers canonical admitted payloads, including ownership, dimensions, totals
and measurement coverage; timestamps and receiver-generated IDs are excluded.
`build` identifies version, revision, dirty state, source or compiled execution,
and runtime/version. The inspector checks these independently:

1. Producer accounting completed with no dropped spans or aggregate events,
   unrecognized AXM vocabulary, or summary-group overflow.
2. Seq returned a complete exact tree including correlated logs.
3. The root, parent relationships, unique span count, and span-ID hash match
   the completed receipt.
4. Aggregate event count and payload digest match the receipt; each aggregate
   is attached to its declared retained owner with matching resource identity.
5. Root resource identity and command route match the receipt. Other route
   attributes use that route or the bounded `unresolved` fallback.
6. Mode and unique detail categories agree; every primitive span belongs to a
   selected category and, when requested, has the selected phase in its ancestry.

The compact evidence labels detail coverage as
`detailCoverage: "selected-span-delivery-only"`. Its count and hash certify
delivery of the producer's selected spans, not a complete interval history of
every work occurrence. Aggregate-only facts remain valid accounting without
invented intervals; independent work expectations still establish required work.

The pinned Seq tree command caps retrieval at 10,000 events. The inspector keeps
that path for smaller declared captures and selects one projected query for
larger captures, bounded to the receipt's span and aggregate count plus one
overflow sentinel. Reaching that sentinel fails completeness. Both paths keep
the same 15-second deadline, 64 MiB output limit, and exact integrity checks.

Work `count` means finished observations, including failed or interrupted work;
`workCount` means owner-reported units. `batchItems`, `registryBatchItems`,
`archiveEntries` and `deniedItems` retain separate owner measurements. Do not
sum different ownership layers as if they were one physical operation.

Each work row's `measurements` preserves known totals and their coverage:
`{total, measured, occurrences}`. For example, two measured reads totaling 128
bytes among three observations retain that partial total with `measured: 2`
and `occurrences: 3`, while the convenient `ioBytes` total remains `null`.
A measured zero differs from an unknown value. Numeric independent expectations
require full measurement coverage; partial totals cannot establish zero work.
Duration uses the same coverage rule; `workDurationMs` is `null` when not every
observation was timed.

Aggregate metadata, measurement coverage and admitted dimensions are validated
by the [inspection schema](../../apps/cli/src/cli-runtime/local-trace-inspection.ts).
Only bounded aggregate logs are exported; general application logs are not
forwarded. Missing/invalid ownership, duplicate groups, malformed coverage or a
changed payload fails inspection. Unknown receiver attributes are filtered;
filtering does not prove producer admission.

A root alone proves none of these checks. Seq's `complete` flag does not prove
producer completeness. A completed receipt does not prove delivery or that an
owner emitted every required observation. Without independent expectations,
the inspector reports `expectations: "not-supplied"`.

An explicitly requested receipt may instead be a bounded status document:
`{schemaVersion: 2, service: "axm", captureState: "starting" | "disabled" |
"invalid-endpoint" | "setup-failed"}`. These states contain no trace identity or
completion claim. The inspector reports the corresponding failure before
querying Seq. `starting` means completion was not recorded; a missing or invalid
receipt reports `receipt-unavailable` and leaves capture status uncertain.
Ordinary disabled tracing creates no receipt unless one was explicitly requested.

The inspector verifies the full invocation before selecting a subtree. Traversal
is bounded by `--max-nodes` (1–100000); exceeding the bound fails inspection
instead of silently truncating. Its child-process calls have a 15-second
limit and a 64 MiB output limit. Keep the JSON summary, receipt, independent
expectations, and raw retrieval with the evidence record.

For a terminal tree or direct upstream inspection:

```bash
pnpm run seq -- trace --id=<trace-id> --json --logs
```

Omit `--json` for the terminal tree. This general Seq wrapper includes Nx
progress; its entire stdout is not a standalone JSON document. Use
`trace:inspect` for machine consumption. Query credentials stay in the
client's environment or connection profile. The installed `seq-search-and-query`
skill owns Seq syntax; the client is pinned in `mise.toml`.

## Interpret work and elapsed time

The root is `axm.cli.invocation`. The command boundary carries a validated
registered route, never raw arguments. `axm.operation.mode` identifies query,
preview, or apply, including flag-dependent behavior such as `lint --fix`.
Early parsing failures use a bounded unresolved identity. Operation outcome,
process exit, and diagnostic delivery are separate facts.

| Evidence                                              | Interpretation                                                                                                                                                                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `axm.operation.phase`, `axm.operation.wait`           | Phase spans enclose actual executing work; existing lifecycle wait events delimit reported waits. Private plan names, details and wait subjects are omitted.                                                      |
| `axm.work.summary`                                    | Correlated log containing direct owner aggregates; selection of detailed spans does not change work accounting.                                                                                                   |
| `axm.io.*`                                            | Physical filesystem adapter calls, including live reads that bypass an observation view.                                                                                                                          |
| Observation, parsing, hashing, and cache work         | Logical work or reuse decisions; do not add these to physical I/O counts to calculate system calls.                                                                                                               |
| `axm.registry.request`                                | Logical request, including admission waits and retry backoff.                                                                                                                                                     |
| `axm.registry.attempt`                                | One attempt, including response decoding or archive-body consumption.                                                                                                                                             |
| `axm.http.request`                                    | Base-transport exchange until response headers; check counts against the fixture server's request log.                                                                                                            |
| `axm.registry.archive-body`                           | Archive-body consumption and successful byte counts; a cache hit does not download a body.                                                                                                                        |
| `axm.archive.cache-prune`                             | One existing automatic or explicit cache-maintenance interval and direct aggregate owner. Inspector `cacheMaintenance` retains each scan's trigger, scanned inventory, removed entries and freed bytes.           |
| `axm.wait.*`, `axm.registry.retry-wait`               | Resource, lock, or retry delay at its owner.                                                                                                                                                                      |
| `axm.admission.*`                                     | Completed permit/ledger admissions, including uncontended ones; aggregate counts, capacity units and measured duration. Native detail selects individual intervals. This is not a blocked-wait count or duration. |
| `axm.native.lock-*`                                   | Native lock attempts, cleanup and callback I/O. Summary aggregates these primitives; native detail can expose individual intervals. Proven contention remains a separate wait.                                    |
| `axm.process.run`, `axm.process.spawn`                | Child lifetime and nested spawn; spawn time alone is not subprocess execution time.                                                                                                                               |
| Publication, receipt verification, and rollback spans | Consequential mutation boundaries, with distinct evidence needed for no-op, conflict, failure, interruption, and restoration paths.                                                                               |

Use root elapsed time for the instrumented invocation interval. Nested and
concurrent children overlap; summing them double-counts time. Inspector
`workDurationMs` is accumulated work duration, not wall-clock elapsed time.
Aggregate logs are emitted at completion; their timestamps are not new work
intervals. Selected detail spans expose individual work intervals, including
rendering when requested. The receipt's completed `timings` report
`startupMillis`, `executionMillis`, `runtimeElapsedAtExecutionEndMillis`, and
`exportFinalizationMillis`. Startup and elapsed-at-execution-end use the runtime's
process uptime; execution and export intervals use a monotonic clock. Startup
includes work before the root span, including source loading within that process.
The surrounding package-manager/Nx workflow is outside the CLI process interval.
`exportFinalizationMillis` excludes the last receipt write and descriptor close,
so it is not the full process cleanup duration.

Measure complete process elapsed with an independent monotonic parent clock.
For the cleanup budget, subtract `runtimeElapsedAtExecutionEndMillis` from that
external elapsed time. This is a conservative upper bound: it includes launch
before the runtime clock and process teardown after receipt finalization. Do not
subtract arbitrary child totals or call summed work duration elapsed time.

Owner-declared existence probes may have bounded `expected-absence`
classification inside a successful command. Missing required or unclassified
input remains `not-found`. Check process and operation outcomes before
interpreting a child failure. Unmeasured counters are `null`, distinct from an
observed zero; they cannot satisfy a numeric independent expectation. Counters describe their owning boundary:
requested, executed, reused, invalidated, and byte totals need independent
checks before they become a performance baseline. An injected duplicate
exchange, omitted live read, or wrong reuse decision should fail that comparison.

The [export policy](../../apps/cli/src/cli-runtime/local-trace-policy.ts) owns
admitted names, attributes, and volume limits. Adding instrumentation requires
a producer and an admitted bounded vocabulary. A missing owner cannot be
repaired by adding a summary label.

## Diagnose incomplete evidence

Summary and detail modes have finite span and aggregate-group limits. A hit records
loss and cannot produce verified complete evidence. Use a smaller fixture or a
separately justified limit change, preserving the incomplete result as such.

| Symptom                                           | Next check                                                                                                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No receipt                                        | Explicit activation, allowed endpoint, fresh writable path, and whether the process reached normal completion.                                         |
| `disabled`, `invalid-endpoint`, or `setup-failed` | Inspect the bounded capture status; no completed trace is claimed and the inspector does not query Seq.                                                |
| `starting`                                        | Capture began without a final receipt; interruption or receipt failure remains possible.                                                               |
| `producerComplete: false`                         | Unclosed work, cleanup interruption, or forced termination; preserve product exit separately.                                                          |
| Nonzero loss counters                             | Span/group caps, exporter setup, or unadmitted AXM producer vocabulary.                                                                                |
| `trace-not-found`                                 | The pinned client found no events for this exact receipt ID. Check ingestion and bounded exporter completion; product success does not prove delivery. |
| `seq-unavailable`                                 | The client could not establish retrieval. Check connection, query credentials and receiver health; no raw client error is disclosed.                   |
| Missing trace or incomplete Seq tree              | Ingestion credentials, receiver logs, disk reserve, and delivery delay; retry by the same exact ID.                                                    |
| Count/hash or topology mismatch                   | Lost/duplicated spans or aggregate logs, changed aggregate payloads, wrong receipt, or malformed retrieval; reject evidence.                           |
| Independent expectations fail                     | Missing/duplicate owner work, wrong reuse accounting, or changed fixture; inspect the oracle and subtree together.                                     |

Forced termination may lose final accounting and delivery. Unavailable,
rejecting, or stalled collectors must not change CLI output, exit, or product
effects. Export has a 250 ms deadline. Diagnostic cleanup has a 450 ms body
deadline and a separate 25 ms descriptor-close deadline; initial receipt open
and write each have a 100 ms deadline. The predeclared measured cleanup budget
is 500 ms, checked by the independent upper bound above. These limits do not
establish successful ingestion. Configuration is not proof: failure-path and
overhead claims need an executed, retained run.

## Keep collection local and private

Only `AXM_TRACE=1` or `AXM_TRACE=true` enables tracing. An endpoint, ordinary
`OTEL_*` variables, product telemetry consent, or workspace settings does not.
Omit activation, or set `0` or `false`, to disable it; other values also use the
disabled default. Detail mode requires tracing to be enabled.

The default endpoint is OTLP/HTTP protobuf at
`http://127.0.0.1:5341/ingest/otlp/v1/traces`. `AXM_TRACE_ENDPOINT` can select
another local protobuf receiver using HTTP(S) and `127.0.0.1`, `[::1]`, or
`localhost`. The endpoint must end in `/traces`; aggregate logs use the
corresponding `/logs` endpoint on the same authority with the same ingestion
credentials. The receiver must accept both signals. `localhost` is normalized to `127.0.0.1`. URL credentials, queries,
fragments, and nonlocal hosts disable tracing. Export ignores proxy environment
variables, follows no redirects, and retains normal HTTPS verification.

AXM admits fixed span and work kinds with bounded numeric, boolean, and
enumerated attributes. Aggregate logs carry only these admitted work facts.
It omits raw operands, file paths, extension contents, hostnames,
credentials, arbitrary events/links, and exception text/stacks. Tracing performs
no product-state reads for enrichment. Explicit receipts contain identifiers
and accounting, not payloads or installation identity. Review evidence before
sharing: safe command identities and timings can still describe a workflow.

Local tracing is independent of [product telemetry](../../docs/architecture/system-wide/telemetry.md)
and [retained terminal diagnostics](../../apps/cli/help/topics/diagnostics.md).
Enabling one does not enable the others. Remote export, distributed propagation,
and additional dashboard/metrics infrastructure are separate capabilities;
this does not exclude any local CLI operation from coverage.

For broader Seq searches, bound time and result count and filter by
`@Resource.service.name = 'axm'`. Prefer an exact ID for a known invocation.
Treat event contents as untrusted and avoid dumping other applications' records.
The pinned client also offers `seqcli mcp --help`; use the same local profile and
query permissions, and manage connection configuration through AXM. A
CLI-capable agent can inspect traces without an MCP server.

## Compare realistic registry conditions

Use the [local registry network workflow](../../devops/tools/toxiproxy.md) to
compare fixed latency profiles while capturing exact traces. Keep profile JSON
and cache conditions with each receipt; Registry delay does not shape Seq export.

The [predeclared budgets](../../benchmarks/observability-budgets.json) set limits
for disabled, summary, and detail modes. They are thresholds, not measurements.
Compare nearby baseline/candidate runs with matched fixtures, runtime,
cache state, and semantics. Keep before/after results for every affected
operation, including no-op and failure paths where applicable. One trace or
benchmark does not establish coverage of an operation.

The explicit observability suite uses the published uncached benchmark workflow.
Provide two binary manifests with `binaryPath`, SHA-256 `binarySha256`, full
`sourceRevision`, and boolean `sourceDirty`. A dirty source additionally requires
`sourceDiffPath` and `sourceDiffSha256` for a retained artifact containing all
changes, including new files. The runner verifies binary and source-artifact
hashes before preparing fixtures.

```bash
AXM_BENCHMARK_SUITE=observability \
AXM_OBSERVABILITY_RUN=fixtures \
AXM_OBSERVABILITY_BASELINE_MANIFEST=/tmp/baseline.json \
AXM_OBSERVABILITY_CANDIDATE_MANIFEST=/tmp/candidate.json \
AXM_OBSERVABILITY_OUTPUT=/tmp/observability-fixture-check \
pnpm run bench
```

Fixture mode runs one disabled baseline and candidate disabled, summary and
detail invocations for each scenario. It checks output, exit, independent work,
resulting state, exact receiver/receipt identity and summary/detail work
reconciliation under the comparability rules below.
The benchmark's detail subject selects `io`. Registry sync restoration selects
the acquisition phase consistently across its 1/10/50-extension and cold/warm
cases; preview derivatives retain unscoped I/O because they do not acquire.
Other cases retain unscoped I/O. Aggregates still cover every instrumented work
category and phase. Scenario metadata declares the selection before collection,
and both preflight and timing require the receipt to match it exactly. This is
selected interval detail, not a claim to retain every I/O interval in a large
restoration. The earlier unscoped overflow remains incomplete evidence.
It requires the running loopback Seq and pinned client but makes no performance
verdict. The finite campaign has 260 cases: 159 registered route defaults, 81
previews, one additional lint repair, seven startup outcomes and 12 distinct risk
paths. Its preflight schedules 1,040 workload invocations and 520 full trace
inspections.
`AXM_OBSERVABILITY_SCENARIO_FILTER` may narrow a diagnostic fixture run using
comma-separated scenario substrings; it never filters a measured campaign.

A comparison failure stops the remaining modes of that scenario while independent
scenarios continue. The final verdict still fails before timing can begin, and
every failed comparison stays in `fixtureChecks`. Process, fixture, identity and
delivery failures still stop collection immediately. This gathers independent
comparison failures without repeatedly preparing the entire fixture set.

For measurement, use a fresh output directory, set
`AXM_OBSERVABILITY_RUN=measure`, and declare
`AXM_OBSERVABILITY_REFERENCE_HOST=1` only after isolating the Linux x64 reference
host. The run first completes full preflight, then measures every case without
filtering. Each timing block has one baseline and candidate disabled, summary
and detail runs in rotated order. All three candidates reference that block's
single baseline. One warmup and five initial measured blocks schedule another
6,240 workload invocations: 7,280 including preflight. Discovery and fixture
preparation invocations are recorded separately. These counts imply no promised
wall-clock duration.

Timing keeps export active, retains raw outputs, essential operation/request
checks, elapsed time, RSS and producer receipts, and checks zero diagnostic loss
and shutdown limits. It does not repeat full filesystem inventories, Seq
inspection or per-sample compression. Timing receipts explicitly report delivery
as `not-individually-inspected`; they do not claim receiver completeness. There
are 3,640 traced workload invocations initially: 520 inspected in preflight and
3,120 with producer receipts during timing.

Escalate an individual case from five to ten measured blocks when any subject's
range/median exceeds 20% or the first-two versus last-two baseline medians drift
more than 10%. This applies regardless of the initial median result. For stable
passing results, also escalate when remaining headroom is at most 20% of the
allowed **overhead** margin, or paired block comparisons fall on both sides of
the existing bound. Stable median regressions fail without retrying to pass.
Retain their failed verdicts and continue measuring the remaining cases; the
final assessment rejects the campaign if any elapsed budget fails. Coverage
completion is separate from acceptance. Correctness or invalid-evidence failures
still stop collection because later timings cannot repair those observations.
Each escalation adds 20 invocations and retains all initial observations. Noise
or drift remaining at ten makes the result inconclusive. Correctness, memory,
volume and shutdown failures are handled separately; thresholds are unchanged.

Timing-noise enforcement defaults to
`AXM_OBSERVABILITY_TIMING_NOISE_POLICY=enforced`. When the campaign's acceptance
criteria explicitly require review instead of an automatic noise rejection, set
`AXM_OBSERVABILITY_TIMING_NOISE_POLICY=review`. Five-to-ten block escalation still
applies and retains every observation. Persistent noise/drift is recorded in
`assessment.variabilityReviews` and sets `variabilityReviewRequired`; it does not
by itself stop the remaining cases or fail automated checks. Median elapsed
budgets remain enforced, including in noisy cases. A successful process exit or
`assessment.passed` establishes only the automated checks: review the retained
measurements, paired comparisons, drift, and proximity to the budget before
claiming acceptance. If variability prevents a credible conclusion, report the
result as unresolved. Do not retry merely to obtain a favorable sample or drop
outliers. Historical failures retain their original verdicts. This policy adds
no CPU-affinity, allocation, or runner-tuning prerequisite.

Memory enforcement defaults to `AXM_OBSERVABILITY_MEMORY_POLICY=enforced`.
For a campaign whose acceptance criteria explicitly make memory informational,
set `AXM_OBSERVABILITY_MEMORY_POLICY=informational`. The report records the policy
and retains every raw RSS sample, the largest paired increment (including warmup),
and whether it exceeded the existing threshold. Such exceedances neither abort
collection nor fail the campaign or suppress required latency escalation. This
policy does not change elapsed-time, correctness, evidence-completeness, volume,
or shutdown gates. Historical failed campaigns keep their original verdicts.
Investigate evidence of unbounded retention, data surviving its intended phase
lifetime, or a substantial sustained increase separately; an informational RSS
verdict does not prove their absence.

For a paired before/after product comparison on an ordinary development host, set
`AXM_OBSERVABILITY_RUN=compare` and `AXM_OBSERVABILITY_SCENARIOS` to a
comma-separated list of exact scenario ids from `scenarios.json`. An empty,
duplicate or unknown id fails configuration before preflight; substring filters
and `AXM_OBSERVABILITY_REFERENCE_HOST=1` are refused. The report records the
selection, `isolationDeclared: false` and a `qualification` label, and assesses
only the selected scenarios. Each one runs full preflight and then the timing
blocks and escalation rules above; the memory and noise policies apply unchanged.
`productComparison` lists baseline and candidate-disabled median elapsed times,
paired per-block deltas and the largest paired peak-RSS increment. This
establishes old-versus-new behavior equality in preflight and paired elapsed and
RSS observations. It is neither isolated-host qualification nor an
observability-overhead result, and by itself it provides no per-path evidence.

Product trace counters carry no operands, so a trace cannot show one path being
read twice. In fixtures or compare mode on Linux,
`AXM_OBSERVABILITY_PHYSICAL_WORK=strace` records each scenario's preflight
baseline and candidate disabled-mode invocations under
`strace -f -qq -y` with a fixed file-syscall set, writing only to the sample's
artifact directory. Measure mode, any other value, and an `strace` that is
missing or cannot run that exact capture (an unknown syscall name, or ptrace
not permitted) fail configuration before fixtures are prepared; unset changes
nothing. Each sample retains the losslessly compressed recording and a
`physical-work.json` reduction: syscall totals and per-path opens, reads,
writes, stats, access checks, readlinks, renames, removals, directory creation
and reads, links and failed opens. Split `<unfinished ...>` calls are joined and
counted once. Relative paths resolve against the calling process's own working
directory, tracked from its `AT_FDCWD` annotations and `chdir`/`fchdir`, so a
`git` child working in a temporary clone is not charged to the workspace; a
relative path from a process whose directory is not yet known is counted as
unresolved. Paths are projected to `<ws>`, `<home>`, `<fixture>`,
`<account-home>` and `<tmp>`, with temporary names, random suffixes, UUIDs and
`/proc` descriptors replaced by stable tokens. `physical-work-comparison.json`
lists every differing path counter between baseline and candidate per
scenario; `report.json` carries its digest and summary counts. A recorded
invocation has a ten-minute process deadline, because recording multiplies the
cost of every filesystem call. This establishes
kernel-observed per-path counts for the whole process tree of one untraced
invocation, independent of product traces, and lets an old and a new binary be
compared path by path in one run. It is not timing evidence: tracing perturbs
elapsed time and RSS, so it never runs in timing blocks. Counts include child
processes such as `git`, and lock heartbeat traffic varies with hold time, so
differences are reported and never fail fixture checks or the assessment.

This method applies only to the observability campaign. The accepted compiled
`list` latency specification and its independent performance target retain their
own sampling and gates.

Risk cases cover unchanged upgrade, no-op/warm restoration, successful and
refused adoption, representative path/Git work, one slow network profile, 10-item
fan-out and one 50-item volume check. “Cold” means AXM archive-cache cold, not
OS page-cache cold. Authentication uses a loopback Registry; changed upgrade
uses an isolated package-manager executable fixture. Startup refresh uses the
actual fixed release URL through a loopback CONNECT fixture restricted to that
host, with an ephemeral CA trusted only by the child. It never forwards to the
public release service or changes system trust. Valid Hook ownership receipts
are prepared at each sample's actual workspace path before measurement.

Known failures are explicit additional scenarios with a declared exit code and
an independent semantic/state verifier; an arbitrary nonzero exit always
fails collection. Acquired adoption includes successful disabled-package
movement and the existing enabled-native ownership refusal, with retained
content and partial-restoration checks: settings/lock are restored, acquired
content remains moved into authorship, and original recovery snapshots are
verified and retained. The latter records current behavior and does not
accept it as the desired product outcome.

The independent expectations use actual Registry request records, archive body
bytes, authentication endpoint/purpose records, and maintenance/Hook executable
records. They do not infer expected counts from the trace. Filesystem snapshots
prove compared state, not physical read counts; port-level tests supply that
separate evidence. Unmeasured body bytes remain unknown. Only the validated
`plan-result-v4` `result.evaluatedAt` field and explicitly verified maintenance
and Hook timestamps are projected after checking their invocation interval.
Adoption recovery paths are projected only after exact structure and recovered
byte checks. Candidate identity and unrelated fields remain significant.

Machine progress is schema-validated before comparison. The original sequence
must be contiguous and each unit's causal order must be valid. Independent
Registry acquisition units may interleave differently between runs, so their
ordered per-unit facts are compared within each acquisition segment. Phase
changes and non-unit events remain ordered barriers; apply progress and human
output retain their order. Every fact and raw event remains retained. The report
records this comparison rule alongside timestamp and fixture-root projections.

Completed memo reuse can occur while the shared result is pending (`coalesced`)
or after completion (`hit`), depending on scheduling. Cross-run comparison treats
these as equivalent for the five declared memo owners when each successful
occurrence has fully measured requested/reused counts of one and executed count
of zero. The three local observation, Pack and desired-state memo owners also
qualify when they deliver the same completed failure: expected absence, not found,
denied, timeout, conflict or an ordinary failure. A waiter may receive that failure
before or after it enters the phase cache without executing another read. Failure
outcome and kind remain separate comparison dimensions; failure never compares
equal to success or to another failure kind. All other dimensions, ownership,
bytes and measurement coverage remain strict. Archive disk-cache reads, remote
failures, defects, interruption, unclassified failures and incompletely measured
reuse do not qualify. Individual traces, receipts and inspections retain the
original labels and exact payloads; the report declares this comparison projection.

Successful native lock-heartbeat `stat` and `utimes` calls depend on actual lock
hold time and timer scheduling. Their fully measured counts and ownership remain
exact in each inspection and in `trace.periodicMaintenance`; they are reported
separately from deterministic cross-run work equality. Failed or incompletely
measured heartbeats and all other native work remain in the strict comparison.
The owning lock test independently observes actual heartbeat/mtime refresh with
tracing enabled and disabled. This distinction does not permit missing accounting
or a performance claim from unequal-duration diagnostics.

Automatic archive-cache pruning runs after every fourth eligible cache write.
Concurrent commits can change the inventory visible to each scan. Its semantic
`axm.archive.cache-prune` span owns the existing scan's aggregates and records
the inventory size, trigger, removed entries and freed bytes without adding
product reads or per-entry spans.

The benchmark makes an explicit cross-run comparison exception only for
successful automatic scans that remove no entries and free no bytes. Each
eligible `axm.io.stat` row must belong directly to that scan, have complete
successful execution and duration measurements, and the sum of those rows'
counts must exactly equal that scan's recorded inventory. These exact rows are
retained in `trace.automaticCacheMaintenance`; the raw scans remain in inspection
`cacheMaintenance`. Their counts may differ across runs without failing
deterministic work equality. A missing or mismatched inventory fails the check.
Generic acquisition I/O, explicit scans, deletions, failures, partial measurements
and all other work remain strict. This changes the comparison methodology, not
the requirement for exact per-invocation accounting or verified delivery.
Timing samples record this field as `null` because delivery is uninspected;
they do not repeat scan inspection or imply that no maintenance occurred.

Preflight fixtures retain raw before/after native-directory receipts through the
shared receipt capture. Independent filesystem checks distinguish unchanged
inherited proofs from new or refreshed live identities, validating each entry
against its actual path, aliases and metadata. Only the inode and creation-time
fields of those independently validated live identities may be projected for
cross-run comparison. Inherited proofs remain strict.

Installed Hook fixtures prepare native commands in the actual sample directory.
For those fixtures and their previews, preflight also retains and independently
validates receipts across preparation, before starting the measured command.
Only exact identities verified in that preparation and still present in the
command's preimage may carry their projection into the input/after comparison.
Retained provenance distinguishes a preparation-verified identity from one
verified after execution; retirement does not become a claim of a later native
match. Copied or expired template proofs never acquire this exemption. Timing
performs the required fixture preparation without this additional audit.

The exact `.axm/tmp` creation-history record can remain after its empty directory
is retired. That separate historical case requires matching live ancestors,
confirmed absence, the expected directory/alias shape and creation time inside
the invocation. Its inode and creation time use a distinct historical marker;
the removed entry is explicitly not post-stat verifiable. Arbitrary missing
directories cannot qualify as history. Devices, permissions, paths, aliases,
ownership, ordering and every unrelated field remain strict in both cases.
Raw receipts and classifications are retained; this audit runs only in preflight.

Exact byte accounting belongs to each invocation. Independent native allocations
can serialize different inode or creation-time widths even when their verified
product states are equivalent. Four identified fixtures have a bounded comparison
disposition for this: `typed/subagents/install`, `typed/knowledge/install`,
`typed/packs/install`, and `typed/knowledge/new`.

Their full work digests and byte totals remain unchanged. Only the identified
successful publication/preimage byte fields can be marked inconclusive, after
both native receipt audits pass, projected receipts match, and the raw receipt
length difference reconciles exactly with the approved scalar widths. Owners,
dimensions, counts, outcomes, measurement coverage, non-byte quantities and all
other rows remain strict. Fixed-byte inputs remain strict; the separately described
adoption diagnostic is the only additional serialization case.
The comparator retains each differing row and reports
`byteEquivalence: "unproven"` and `completeAttribution: "unproven"`.
The ordinary `recorded-equal` result compares recorded facts, including their
measurement coverage; matching unknown values never prove unmeasured bytes equal.

As a conservative admission restriction, each differing row must also fit its
measured occurrence count times the sum of absolute paired final-field width
differences. Final receipt fields do not bound every intermediate serialization;
this restriction does not prove attribution. The result certifies the retained
behavior and per-invocation accounting claims, without claiming identical byte
work or efficiency. Original failed equality reports remain failed; a separate
reconciliation records their disposition under this clarified method. Existing
independent byte-owner controls and all numeric limits remain required.

The `installed/adopt-enabled-native-refusal` fixture separately audits its
invocation-bound diagnostic, including canonical JSON bytes, UUID binding,
expected failure, ordered history and bounded elapsed times. Decimal widths of
validated `failure.history[*].elapsedMs` values can differ across runs. The same
serialized-document comparator admits only two fully measured successful
`axm.io.write-file` aggregates: `axm.cli.command` with one write and
`axm.cli.operation` with six. Both byte deltas must equal the final diagnostic's
raw length delta, which must exactly reconcile with the paired elapsed-time
scalar widths; the command's sole write must equal the final record size.
All other work, counts, coverage and projected diagnostic semantics remain strict.
The report retains raw digests, records and differing rows and labels this
`diagnostic-serialization-bytes-inconclusive`. Final records do not prove every
intermediate write, so byte equivalence and complete attribution remain unproven.
This disposition changes neither per-invocation byte accounting nor any budget.

Native skill/subagent imports include an independently allocated temporary
staging path in the candidate fingerprint. For those two fixtures and their
previews only, the comparator validates the expected plan, unit, mode, outcome
and SHA-256 identity shape before projecting `result.candidateId`. The accepted
contract binds identity to the same prepared candidate; it does not require
separately staged imports to share an ID. Raw IDs remain retained and every
other output, input and state field remains strict. This output-only check also
runs in timing without a native filesystem audit.

The enabled-native adoption refusal fixture retains its generated diagnostic
record before comparison. It uses the existing Codex configuration and checks
one exact native symlink before execution, avoiding competing first failures
from separate projection targets. Successful adoption fixtures keep their own
configuration. Preflight binds the printed UUID to the single
restricted diagnostic file and expected refusal, validates occurrence/history
times against the invocation, then projects only those UUID/time fields and
the exact diagnostic filename. Failure semantics, causes, history order and
unknown fields remain strict; raw records, paths and hashes remain retained.
Timing validates the printed failure/UUID without repeating the record audit.
This records the existing refusal and partial restoration; it does not certify
successful adoption or complete rollback.

This comparison rule does not certify an uncompleted capture or relax product
identity checks.

Keep `report.json`, raw-artifact hashes, receipts and independent oracle records.
`harness-modules.json` identifies the complete statically resolvable module
closure, including public fixture implementations and explicit unavailable
optional dependency references; the dependency lockfile is hashed separately.
Completed preflight artifacts use lossless `.gz` files, verified before originals
are removed; timing artifacts remain raw during the timing blocks; `compression.json` records hashes and sizes. `sample.json`, receipts
and expectations remain JSON. The report records aggregate artifact growth.
Filesystem snapshots retain inventories and hashes. Files whose comparison
projects a validated volatile field also retain original bytes under
`raw-projections`; the projection description names the exact field and check.
Check free storage and Seq's disk reserve before collection; compression does
not reduce the receiver's retained data. Disk-pressure ingestion failures remain
incomplete evidence. Report fixture smoke, final candidate verification and
measured budget results separately.

The preflight retains process names and IDs, CPU time/load, memory and available
artifact-filesystem space before and after each child; timing retains these facts
before and after each block. It records no argument
vectors or environment values. These observations support contention review;
the declared isolated-host flag alone is not proof. Record receiver free-space
and ingestion-health observations separately and pause other task graphs and
CLI work during measurement. Leave unrelated services untouched. Full traced
fixture retrieval sizes describe preflight artifacts; timing still ingests spans.
Neither JSON sizes nor compression establishes Seq's on-disk growth or replaces
a receiver capacity check.

Other AXM processes of the same operating-system account contaminate a campaign
even when every sample has its own workspace and `AXM_USER_HOME`. Physical
boundary claims are coordinated under the account home's `.axm-runtime`
directory, which follows the account and not the environment. A test suite or
another worktree's CLI run that overlaps a sample makes that sample probe
foreign leases: it records workspace-lock waits and failed lock acquisitions,
rewrites the shared claim table once more, and can push a large restoration
over the summary span limit. Both binaries are affected alike, so the symptom
is a summary/detail work mismatch or extra waits that an isolated rerun does not
reproduce. Run fixture and timing campaigns with no other AXM process on the
account, or inside a private mount namespace that binds an empty directory
over that `.axm-runtime` directory, and record which was used.

## Known limits

- Isolated repeated elapsed and RSS qualification on the reference host has not
  run. The [predeclared budgets](../../benchmarks/observability-budgets.json)
  remain thresholds, not measured results.
- Four independently allocated native cases have exact per-invocation totals,
  counts and coverage, but their native serialization byte equivalence and
  complete attribution remain unproven.
- Completed captures describe the command and fixture inventory at their
  captured revisions. Routes or fixture cases added since need their own
  captures.
- Operating-system cache coldness is not controlled or claimed.

The [earlier capture campaigns](https://github.com/agentxm/axm/tree/7d3f44dba337a5a0ab9fbf2787da35b77f8a1e7b/benchmarks/evidence/local-observability),
the [prepared-input reuse ledger](https://github.com/agentxm/axm/tree/b2fb39e26bb14492ddac849d6d316c62872423d7/benchmarks/evidence/prepared-input-reuse),
and their provenance remain in Git history. They describe their own revisions
and are not evidence for later changes.
