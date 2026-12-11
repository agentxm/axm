# AXM CLI quality

A user should be able to inspect a workspace in half a second, change one extension
in about a second, and restore a typical workspace in a few seconds. Success includes
the resulting workspace, native projections, and reported outcome. A fast command
that leaves a dangling link or skips an authorization check fails the scenario.

## Standing commitments

| Scope                   | Commitment and owner                                                                                                                                                                                                                                                                                       |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ordinary inventory      | The compiled CLI must finish listing 30 locked extensions in **under 500 ms at p95** on the warm Linux reference host, including startup and exit. [Executable specification](apps/cli-e2e/src/ordinary-inventory-latency.spec.ts)                                                                         |
| Terminal responsiveness | The built CLI targets **300 ms median / 400 ms p95** to first output for version and interactive listing, and **700 ms p95** to a settled warm listing. [Terminal design](docs/architecture/commands/terminal-design.md#time-to-first-output)                                                              |
| Bounded work            | Accepted specifications cover no-op update, instruction discovery, path resolution, output size, and trace aggregation. Tracing has its own elapsed-time and additional-memory budgets. [Specification catalog](specifications/catalog.md), [observability budgets](benchmarks/observability-budgets.json) |

## Proposed workflow targets

Median seconds from **fresh source CLI process start to exit**. Use 50 resolved extensions as
the reference and repeat at 25 to expose growth. These are engineering targets for review.
An accepted product requirement belongs in an executable specification. The source medians
and the compiled Linux p95 answer different questions.

| User action                                                                         | Direct loopback |       Moderate Registry latency |
| ----------------------------------------------------------------------------------- | --------------: | ------------------------------: |
| Inspect locally (`--version`, `list`, single-item `show`)                           |          0.50 s |                          0.50 s |
| Install, enable, disable, or update one named extension, archives warm              |          0.90 s | 1.50 s for Registry-backed work |
| Uninstall one leaf extension / remove a Pack with exclusive and shared members      |   1.00 / 1.25 s |   Same as direct for local work |
| Install a Pack with one new member / four new members, archives warm                |   0.90 / 1.25 s |                   1.50 / 2.00 s |
| Settled `sync --preview` or `sync` / repair one missing projection                  |   1.00 / 1.50 s |   Same as direct for local work |
| Check for updates across the workspace, all current / discover and apply one change |   1.00 / 1.50 s |                   2.00 / 2.50 s |
| Apply a targeted Pack membership change / update several kinds together             |   1.00 / 1.75 s |                   1.75 / 3.00 s |
| Restore a locked workspace, archive cache warm / empty                              |   2.00 / 3.00 s |                   2.50 / 5.00 s |

For scale, at AXM `da3ad1dcd` the 50-extension medians on an M4 Pro with the historical 25 ms archive delay
were 0.51 s for list, 0.65–0.82 s for installing one item across the seven kinds,
0.87 s for settled Sync preview, 1.19 s for an all-current update, and 2.20 / 3.25 s
for warm / cold restore. The gaps make the proposed ceilings useful for prioritizing work.

Use the direct ceiling for wholly local operations under either profile. For the same warm
target and payload, adding 25 healthy neighbors should add at most **0.10 s** for single-item
install, targeted update, or leaf enable/disable, **0.15 s** for leaf uninstall, and **0.20 s**
for one projection repair. Compare medians within a profile. Whole-workspace discovery and
restore have their own elapsed-time ceilings because their requested work grows with the workspace.

**Reference workload.** Use all seven kinds (Skills, MCP servers, Subagents, Rules, Hooks,
Knowledge, and Packs), one configured agent, and two overlapping Packs with both exclusive
and shared members. Use identical small package archives for shared identities at both widths.
For restore, start with settings and lock only. Warm means AXM's archive cache contains the
exact package bytes. Cold means that cache is empty. In both cases the process is new, the
source transpiler is primed, and the OS page cache is uncontrolled.

**Network conditions.** Use two profiles for the targets above.

- For **direct loopback**, set `AXM_BENCH_ARCHIVE_DELAY_MS=0`. The CLI still makes real requests
  to the local fixture. The historical mixed benchmark waited 25 ms after sending headers for
  each archive GET. Metadata responses and warm-cache operations incurred none of that delay.
  At `da3ad1dcd` on an M4 Pro, restoring 50 extensions with an empty cache took a median
  2.13 s with zero added delay and 3.24 s with the 25 ms delay (three runs per setting).
  Keep the latter setting for reproducing historical runs.
- For **moderate Registry latency**, keep the fixture delay at zero and apply the existing
  `typical` proxy profile to all Registry traffic (50 ms in each direction, zero jitter,
  unlimited bandwidth). Compare with the same proxy set to `baseline` to isolate transport
  delay. This is a repeatable workload assumption. A claim about typical user latency
  needs measurements against live providers.

The mixed source campaign and the compiled network campaign with Skills run separately today.
The moderate mixed column needs its first matched measurement before promotion to a regression gate.
[Mixed campaign](benchmarks/evidence/mixed-workspace/README.md),
[Registry network profiles and campaign](devops/tools/toxiproxy.md#profiles-and-measurements).

## Evidence and operating assumptions

- Run at least three untraced trials per case on an idle reference machine. Compare changes in
  alternating revision order on equivalent starting state. Record host, revision, per-case
  median and range, and repeat close calls. Exclude setup and outcome checks from the clock.
  Check lock state, installed bytes, projections, and shared Pack ownership after each trial.
- For interactive commands, measure time to the first **usable prompt** and time from the last
  answer to exit separately. Report human input time, device polling, and live Registry, HTTP,
  or Git waits separately from controlled results. Use traces from separate runs to explain
  seconds on the critical path and count overlapping waits once.
- During one CLI operation, assume other processes leave the files and directory entries AXM
  reads or writes unchanged. A preview and a later apply are separate operations. Apply checks
  inputs and destinations under the lock, AXM accounts for its own writes, and the transaction
  owns rollback. [Workspace mutation boundary](docs/architecture/workspace/execution.md#mutation-boundary)
- CPU utilization, peak memory, and individual syscall counts are outside these workflow
  targets. Existing tracing budgets still apply. Prefer the simplest implementation that
  meets the time and correctness goals. Use work counts to investigate elapsed time and to
  verify explicit work bounds.
