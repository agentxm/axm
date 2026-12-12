# Performance

AXM measures the time a user waits to act or to finish a task. These are standing
engineering targets for the distributed CLI. The existing executable specification
for ordinary inventory also applies.

## Workflow targets

Each ceiling applies to the **median** for one scenario on a recorded reference host.
Time a fresh compiled CLI process from launch through exit, except for the interactive
row, which ends when the first prompt accepts input.

| User task                    | Scenario                                                                                                    | Ceiling                                                                      |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Reach a usable prompt        | Local interactive operation, such as the first agent picker in setup, with a terminal attached              | **0.50 s**                                                                   |
| Inspect installed extensions | Local `list` and single-item `show`, scored separately                                                      | **0.50 s** each                                                              |
| Change one named extension   | Warm single install and targeted update, scored separately for each of the seven kinds                      | **0.90 s** direct, **1.50 s** with moderate Registry latency                 |
| Preview local sync           | Local `sync --preview` on a settled workspace                                                               | **1.00 s**                                                                   |
| Check for updates            | Whole-workspace `update --preview` and `update` with all extensions current under moderate Registry latency | **0.90 s** for preview, **1.00 s** for apply                                 |
| Restore a locked workspace   | Direct loopback, starting with settings and lock only                                                       | **2.00 s** with a warm archive cache, **2.25 s** with an empty archive cache |

**Healthy-neighbor limit.** For each warm single install and targeted update, adding
25 healthy extensions may add at most **0.10 s**. Subtract the 25-extension median
from the 50-extension median for the same command, kind, target bytes, and network
profile. Both the absolute ceiling and the growth limit must pass.

A fresh filesystem metadata read is a reasonable choice when it simplifies ownership or
invalidation and the operation meets its time and work budgets. To justify a cache, name
the affected workflow and compare the simpler implementation on the same fixture. Keep
accepted work bounds, including the [instruction discovery specification](../packages/core/workspace-kernel/src/projection/instructions/discovery-cost-follows-directory-count.spec.ts),
when both designs meet the elapsed-time target.

## Reference workload and run rules

- Use 50 resolved extensions across Skills, MCP servers, Subagents, Rules, Hooks,
  Knowledge, and Packs. Configure one agent and include two overlapping Packs with
  exclusive members and a shared Skill. Repeat the single-change cases at 25 extensions.
  Keep the target package, its payload, and the requested change identical at both widths.
  [Mixed-workspace fixture](../benchmarks/evidence/mixed-workspace/README.md)
- For direct loopback, set `AXM_BENCH_ARCHIVE_DELAY_MS=0`. For moderate Registry latency,
  keep that delay at zero and route all Registry traffic through the `typical` proxy
  profile (50 ms in each direction, zero jitter, unlimited bandwidth). Use the same
  proxy on its `baseline` profile for a matched network comparison.
  [Registry network profiles](../devops/tools/toxiproxy.md#profiles-and-measurements)
- Warm and empty refer to AXM's archive cache. Seed the exact verified archive bytes for
  warm acquisition and restore. Leave host filesystem caches unrestricted. Restore the
  same starting workspace for each trial. For the interactive case, use a scripted
  terminal to verify that the displayed prompt accepts the expected input. In setup,
  press Space on the first choice and verify the selection changes before cancelling.
- Run at least three fresh processes per case on the same idle reference machine.
  Record host, OS, binary digest, revision, fixture, cache state, profile, and individual
  times. Report the median and range. Alternate revision order for comparisons and repeat
  close calls. Exclude fixture setup and verification from the timer. A wrong exit or
  workspace outcome fails the scenario. Verify installed material, native projections,
  and shared Pack membership where applicable.
- Disable tracing and work probes during timed trials. Run diagnostics separately to
  attribute elapsed time, counting overlapping waits once. Record live-provider results
  separately. CPU utilization, peak memory, and syscall counts are outside these workflow
  targets. [Tracing overhead budgets](../benchmarks/observability-budgets.json)

## Existing requirements and evidence

Ordinary `list` has an accepted **under 500 ms at p95** requirement on the warm Linux
reference host with 30 locked extensions. Terminal design also targets first output within
**300 ms median / 400 ms p95** for version and listing, with a settled warm listing within
**700 ms at p95**. First output, first usable input, and process exit each have a distinct
measurement boundary. [Inventory specification](../apps/cli-e2e/src/ordinary-inventory-latency.spec.ts),
[terminal design](../docs/architecture/commands/terminal-design.md#time-to-first-output).

The 50-extension source campaign at `da3ad1dcd` on an M4 Pro measured 0.51 s for list,
0.65–0.82 s for installing one item across all seven kinds, and 0.87 s for settled Sync preview.
The fixture used a historical 25 ms delay on archive bodies. A matched empty-cache restore
took 2.13 s with zero added delay and 3.24 s with the historical delay (three runs per setting).

Run `mise exec -- pnpm run bench:quality` for the compiled scorecard. Set
`AXM_SCORECARD_CASES=install/skills/direct` for the paired widths or append
`/50` for one case. Each run writes its host record, fixture manifests,
individual durations, medians, ranges, independent growth verdicts, and outcome
evidence under `test-results/cli-quality/`. A missed ceiling produces a failing
exit status. Selected runs are partial. Close results within 25 ms of either
ceiling receive two additional trials at both widths. For a separate diagnostic
run, select a noninteractive case and set `AXM_SCORECARD_TRACE=1` with the local
Seq receiver running. For a matched untraced network control, select moderate
cases and set `AXM_SCORECARD_NETWORK_CONTROL=1`. It runs the identical workload
through the baseline proxy. Both diagnostic modes write unscored observations.

The [compiled findings report](../benchmarks/evidence/cli-quality/README.md) records the first full scorecard and matched network controls.

The source campaign remains available for historical revision comparisons and
the compiled network campaign for controlled network experiments.
[Mixed campaign](../benchmarks/evidence/mixed-workspace/README.md),
[compiled network campaign](../devops/tools/toxiproxy.md#repeat-the-operation-matrix).
