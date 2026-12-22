---
generated_by: dotspec
type: system-quality-attribute-spec-report
source: "../../../specs/quality/performance/performance.quality-attribute.spec.md#performance"
---
[AXM](<../../axm.system.spec-report.md>) › [Quality attributes](<../../axm.system.spec-report.md#quality-attributes>)

# Performance

## Definition

AXM measures the time a user waits to act or to finish a task. These are standing
engineering targets for the distributed CLI. The requirement
for ordinary inventory also applies.

### Workflow targets

Desirable times guide optimization. Only acceptance ceilings block a release.
Use the median on a recorded reference host unless a percentile is specified.
Time a fresh compiled CLI process from launch through exit for ordinary commands.
The setup trial records two independent intervals from launch, one to the first
terminal byte and one to the first input confirmed by a change of selection.

| User task                                                        | Desirable | Acceptance ceiling |
| ---------------------------------------------------------------- | --------: | -----------------: |
| First output in interactive setup                                |    0.20 s |             0.30 s |
| Ready for input in the setup picker                              |    0.50 s |             1.00 s |
| Local `list` and each single-item `show`                         |    0.50 s |             1.00 s |
| Warm named install or targeted update, direct                    |    1.00 s |             1.25 s |
| Warm named install or targeted update, moderate Registry latency |    1.50 s |             2.00 s |
| Local `sync --preview` on a settled workspace                    |    1.00 s |             2.50 s |
| All current, `update --preview` with moderate Registry latency   |    0.75 s |             1.00 s |
| All current, `update` with moderate Registry latency             |    1.00 s |             1.25 s |
| Restore from settings and lock, direct, warm archive cache       |    3.00 s |             5.00 s |
| Restore from settings and lock, direct, empty archive cache      |    5.00 s |             5.00 s |
| Growth of each named operation from 25 to 50 extensions          |    0.10 s |             0.25 s |

Score each named install and update separately for all seven kinds.
Subtract the 25-extension median from the 50-extension median for the same
command, kind, target bytes and network profile. Both absolute ceilings and
the growth ceiling must pass.

[Ordinary inventory](<../../requirements/cli-list-ordinary-inventory-latency.requirement.spec-report.md>)
has a separate p95 goal of 500 ms and requires **under 1 second** per output
mode on the warm Linux reference host with 30 locked extensions.

A fresh filesystem metadata read is a reasonable choice when it simplifies ownership or
invalidation and the operation meets its time and work budgets. To justify a cache, name
the affected workflow and compare the simpler implementation on the same fixture. Keep
accepted work bounds, including the [instruction discovery specification](<../../requirements/workspace-instructions-discovery-cost-follows-directory-count.requirement.spec-report.md>),
when both designs meet the elapsed-time target.

### Reference workload and run rules

- Use 50 resolved extensions across Skills, MCP extensions, Subagents, Rules, Hooks,
  Knowledge, and Packs. Configure one agent and include two overlapping Packs with
  exclusive members and a shared Skill. Repeat the single-change cases at 25 extensions.
  Keep the target extension, its payload, and the requested change identical at both widths.
  [Mixed-workspace fixture](<../../../benchmarks/mixed-workspace-fixture.ts>)
- For direct loopback, set `AXM_BENCH_ARCHIVE_DELAY_MS=0`. For moderate Registry latency,
  keep that delay at zero and route all Registry traffic through the `typical` proxy
  profile (50 ms in each direction, zero jitter, unlimited bandwidth). Use the same
  proxy on its `baseline` profile for a matched network comparison.
  [Registry network profiles](<../../../devops/tools/toxiproxy.md#profiles-and-measurements>)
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
  targets. [Tracing overhead budgets](<../../../benchmarks/observability-budgets.json>)

### Existing requirements and evidence

[Terminal design](<../../../docs/architecture/commands/terminal-design.md#time-to-first-output>)
also tracks first output within 300 ms median and 400 ms p95 for version and
listing, with a settled warm listing within 700 ms at p95. These diagnostics
are separate from the interactive setup and ordinary inventory measurements.

The 50-extension source campaign at `da3ad1dcd` on an M4 Pro measured 0.51 s for list,
0.65–0.82 s for installing one item across all seven kinds, and 0.87 s for settled Sync preview.
The fixture used a historical 25 ms delay on archive bodies. A matched empty-cache restore
took 2.13 s with zero added delay and 3.24 s with the historical delay (three runs per setting).

Run `mise exec -- pnpm run bench:quality` for the compiled scorecard. Set
`AXM_SCORECARD_CASES=install/skills/direct` for the paired widths or append
`/50` for one case. Each run writes its host record, fixture manifests,
individual durations, medians, ranges, targets, ceilings, growth verdicts, and outcome
evidence under `test-results/cli-quality/`. A missed ceiling produces a failing
exit status. Selected runs are partial. Close results within 25 ms of either
ceiling receive two additional trials at both applicable widths. Either setup
interval can trigger the same two extra picker trials. For a separate diagnostic
run, select a noninteractive case and set `AXM_SCORECARD_TRACE=1` with the local
Seq receiver running. For a matched untraced network control, select moderate
cases and set `AXM_SCORECARD_NETWORK_CONTROL=1`. It runs the identical workload
through the baseline proxy. Both diagnostic modes write unscored observations.

The [compiled findings report](<https://github.com/agentxm/axm/blob/14cccdf8f4774ddb2994caac71c07a44e89609d7/benchmarks/evidence/cli-quality/README.md>) records the first full scorecard and matched network controls.

The [source campaign](<https://github.com/agentxm/axm/blob/14cccdf8f4774ddb2994caac71c07a44e89609d7/benchmarks/evidence/mixed-workspace/README.md>) is retired; its
results above remain for historical comparison. Use the
[compiled network campaign](<../../../devops/tools/toxiproxy.md#repeat-the-operation-matrix>)
for controlled network experiments.

## Related specifications

**Classifies**

- [Changelog entries are read in time proportional to the file](<../../requirements/changelog-entries-parse-cost-follows-input-size.requirement.spec-report.md>)
- [Complete ordinary results fit bounded reference profiles](<../../requirements/cli-output-reference-size-budgets.requirement.spec-report.md>)
- [Default summaries preserve work accounting as item counts grow](<../../requirements/cli-local-tracing-summarizes-work.requirement.spec-report.md>)
- [Instruction discovery reads each directory once and probes only links](<../../requirements/workspace-instructions-discovery-cost-follows-directory-count.requirement.spec-report.md>)
- [Native path inspection avoids unrelated ancestor entries](<../../requirements/workspace-locations-resolution-cost-follows-path-depth.requirement.spec-report.md>)
- [Thirty locked extensions list within one second](<../../requirements/cli-list-ordinary-inventory-latency.requirement.spec-report.md>)
- [Unchanged update avoids native observations](<../../requirements/cli-update-no-op-work-is-bounded.requirement.spec-report.md>)
- [Update reads each Registry identity's selection metadata once](<../../requirements/cli-update-reads-registry-metadata-once.requirement.spec-report.md>)

---

[View source](<../../../specs/quality/performance/performance.quality-attribute.spec.md#performance>)
