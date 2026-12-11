# Compiled CLI performance review, 2026-12-11

The [source resolution follow-up](source-resolution.md) measures cross-kind Registry batching and reuse of an approved Git checkout through apply against a fresh baseline at `1a649a014`.

The compiled Darwin ARM64 CLI passed 67 of 69 median ceilings and 27 of 28 growth comparisons. All 211 timed invocations produced the expected outcome. All-current update on the moderate Registry took 2.335 s against 2.00 s. Warm locked restore took 2.077 s against 2.00 s. Direct Hook install grew by 100.314 ms against 100 ms, while both absolute times were under half a second. The full command exited 1 for those three misses.

## What was measured

The Apple M4 Pro host ran Darwin 27.2.0. The benchmark built AXM 0.53.3 from revision `9699f05ee88997ce1ebd71168e22fc66becc40bc`. The compiled executable had SHA-256 `5df42dae5c7b0e63c68c12b91c31d24697adabdf26822e52c750428461acaa74`. The published command took 2 min 59 s including the Nx build workflow. Fixture preparation, verification, and harness work brought the scorecard itself to 173.15 s, of which 125.86 s was timed CLI work.

Each noninteractive observation times a fresh compiled process through exit with JSON output. The local interactive case ran `setup --scope user` from the 50-extension project with an uninitialized user scope. A real PTY sent a filter as soon as the picker displayed its input hint, verified the filtered screen, cancelled, and verified terminal restoration. Only the interval through input dispatch enters the score. Filesystem caches remained unrestricted. Warm and empty describe the AXM archive cache. The two widths used the same published bytes for every common package and the same target release. The mixed fixture had one configured project agent and two overlapping Packs. The typical network profile added 50 ms in each direction, zero jitter, and no bandwidth cap or simulated server processing delay.

The run used a developer workstation. No other AXM build, test or trace campaign was scheduled during its timed trials. Background desktop activity was unrestricted, so the sub-millisecond overage warrants confirmation on a dedicated host. The full run used three rounds, reversing width order in the middle round. Both widths of direct Hook install received two additional observations under the predefined 25 ms close-call rule. Every retained sample is included. Tracing and request recording were disabled throughout timing. The separate Linux 30-extension inventory p95 requirement remains covered by its existing executable specification. This Darwin campaign did not exercise that host-specific requirement. All Registry results here use controlled loopback fixtures.

[Standing targets and reproduction](../../../quality/performance.md), [reference host](host.json), [25-extension fixture](fixture-25.json), [50-extension fixture](fixture-50.json), [individual trials](samples.jsonl), [outcome checks by case](outcomes.json), [full medians, ranges and verdicts](scorecard.json).

## Workflow medians

Seconds from the fresh process start. Each range spans every retained observation, including repeats. The scorecard uses unrounded values.

| Scenario at 50 extensions | Median (s) |   Range (s) | Ceiling (s) | Verdict |
| ------------------------- | ---------: | ----------: | ----------: | ------- |
| `setup/prompt`            |      0.139 | 0.138–0.148 |       0.500 | pass    |
| `list`                    |      0.147 | 0.147–0.213 |       0.500 | pass    |
| `sync/preview`            |      0.545 | 0.541–0.549 |       1.000 | pass    |
| `update/current`          |      2.335 | 2.306–2.376 |       2.000 | miss    |
| `sync/restore-warm`       |      2.077 | 2.053–2.105 |       2.000 | miss    |
| `sync/restore-cold`       |      2.143 | 2.109–2.147 |       2.250 | pass    |
| `show/skills`             |      0.165 | 0.163–0.179 |       0.500 | pass    |
| `show/subagents`          |      0.166 | 0.164–0.168 |       0.500 | pass    |
| `show/rules`              |      0.183 | 0.181–0.186 |       0.500 | pass    |
| `show/hooks`              |      0.179 | 0.178–0.181 |       0.500 | pass    |
| `show/mcps`               |      0.163 | 0.162–0.163 |       0.500 | pass    |
| `show/knowledge`          |      0.187 | 0.187–0.191 |       0.500 | pass    |
| `show/packs`              |      0.163 | 0.160–0.163 |       0.500 | pass    |

## Single-extension changes

Each cell gives the median seconds at 25 and 50 extensions, followed by the increase in milliseconds. Direct and moderate ceilings are 0.90 s and 1.50 s respectively. The growth ceiling is 100 ms for every pair. Bold flags any missed ceiling in the cell.

| Kind      |               Install direct |    Install moderate |       Update direct |     Update moderate |
| --------- | ---------------------------: | ------------------: | ------------------: | ------------------: |
| skills    |          0.269 / 0.304 (+35) | 0.708 / 0.731 (+23) | 0.268 / 0.308 (+39) | 0.593 / 0.639 (+47) |
| mcps      |          0.247 / 0.257 (+11) | 0.802 / 0.820 (+18) | 0.295 / 0.316 (+21) | 0.842 / 0.890 (+48) |
| subagents |          0.261 / 0.282 (+21) | 0.845 / 0.855 (+11) | 0.282 / 0.315 (+33) | 0.733 / 0.767 (+34) |
| rules     |          0.324 / 0.368 (+44) | 0.980 / 1.053 (+73) | 0.333 / 0.381 (+49) | 1.001 / 1.059 (+58) |
| hooks     | **0.338 / 0.438 (+100.314)** | 1.120 / 1.181 (+61) | 0.320 / 0.378 (+57) | 0.875 / 0.928 (+52) |
| knowledge |          0.323 / 0.389 (+66) | 0.984 / 1.042 (+59) | 0.311 / 0.363 (+53) | 0.754 / 0.800 (+46) |
| packs     |          0.245 / 0.269 (+24) | 0.567 / 0.589 (+22) | 0.307 / 0.340 (+33) | 0.860 / 0.892 (+33) |

## Where users wait

The following diagnostics used the exact measured executable. The matched zero-latency control used the baseline proxy, the same fixture recipe, verified outcomes and three fresh processes per case. Separate traced invocations recorded Registry traffic and compared delivered span IDs with the producer receipt. The trace consumer assigns each interval to one category, with Registry intervals taking priority when nested in a phase. Phase durations are investigation budgets. Some work within them is necessary. The difference between two network profiles is a sensitivity measurement, not a forecast for a production service.

1. **All-current update.** Removing the simulated network delay lowered the median from 2.335 s to 0.942 s, a 1.393 s difference. The moderate trace saw 18 successful Registry requests, zero archive bodies, and zero retries. Selection batches arrived in successive waves. Eight single-item exact authorizations arrived in two groups, and two eight-item authorizations followed later. Registry intervals occupied 1.278 s of the 2.385 s traced process, including 1.065 s overlapping a named phase. Preparation, apply, and validation outside Registry intervals took 0.413 s, 0.388 s, and 0.155 s. Start by checking which independent selections can share an existing batch request and which exact authorizations can share a decision within its valid lifetime. At this simulated latency, removing four serialized round trips would save roughly 0.4 s **if they delay exit**. The measured overage is 0.335 s. The existing API already accepted multi-item requests in this trace. Establish the client-side limit before proposing a protocol change.
2. **Locked restore.** Warm restore missed by 0.077 s. Empty-cache restore passed with 0.107 s to spare. Emptying the archive cache added 0.066 s to the untraced median. The warm and empty traces delivered zero and 50 archive bodies respectively, yet apply occupied 1.576 s and 1.578 s, and preparation 0.423 s and 0.434 s. Registry occupied only 0.044 s and 0.078 s on direct loopback. Start with a breakdown of materialization and native projection writes during apply. Recovering 5% of the warm traced apply interval would be about 0.08 s. That is the scale needed to clear the ceiling, not a proved saving. Both cache states would benefit.
3. **Direct Hook install.** The width delta was 100.314 ms after five observations at each width. The 0.314 ms overage is smaller than the observed range at either width. The two direct traces each issued seven Registry requests. Preparation rose from 0.106 s to 0.189 s, while apply rose from 0.116 s to 0.125 s. Inspect what preparation does for healthy neighbors before changing shared snapshot ownership. There is evidence of a width cost, but this run cannot establish a reproducible sub-millisecond miss. Under moderate latency, Hook install still passed at 1.181 s. Its matched network control took 0.440 s, suggesting it could also benefit from fewer sequential authorizations.

Across these traces Git occupied zero measured time. For all-current update, the trace left 0.054 s inside the root outside the named categories, plus 0.057 s of startup and 0.041 s outside the root after startup. For warm restore those values were 0.120 s, 0.057 s and 0.045 s. The traces do not establish a large saving from filesystem metadata caching. The performance priority is Registry sequencing on all-current update, followed by restore apply. Keep the width check as a regression guard.

[Zero-latency control observations and profile](network-control.json), [exclusive phase times, trace identities, request sequence and delivery counts](diagnostics.json).

## December 11 cleanup diagnostics

| Opportunity                            | Change in ownership                                                                                                                                                                                                                                                                                       | Verification                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pack membership scenario identity      | The mixed inventory owns the arguments and starting release for both membership updates. The source-resolution campaign now consumes its whole-workspace recipes for current, preview and membership, uses the current apply recipe in its refusal cases, and starts Toxiproxy inside the Registry suite. | The membership smoke run below used the same initial-state digest within each width. Both commands advanced `@acme/packs/bench-080`, replaced Skill 013 with Skill 082 and left the shared Skill installed. The targeted command reported one committed unit. Whole-workspace update reported one committed unit plus 18 unchanged units at 25 extensions and 43 at 50. |
| Trace delivery and elapsed attribution | The inspector and timing reader use the same receipt classification, bounded Seq retrieval, retained-span identity and work-summary verification. The timing reader owns interval attribution. A producer-loss verdict leaves verified retained intervals available and marks walk totals unknown.        | The inspection suite passed all 48 examples, including the small-tree and 10,000-span projections, a stale receipt, missing or duplicate spans, and missing or overflowing summaries. A disposable rename of the span collector passed. Disabling its digest comparison made the mismatched-receipt example fail.                                                       |

Reproduce with the repository dependencies installed. The membership result is in the printed campaign directory under `samples.jsonl`. Each sample includes the actual process arguments, initial-state digest and package changes. The adjacent `stdout` file contains the CLI plan counts. Only the targeted invocation included `@acme/packs/bench-080`. Both passed `--accept-execution-changes --json --non-interactive`.

```sh
export NX_TUI=false NX_DEFAULT_OUTPUT_STYLE=static NX_TASKS_RUNNER_DYNAMIC_OUTPUT=false
AXM_BENCH_MODE=smoke AXM_BENCH_SCENARIOS=update/membership,update/workspace-membership \
  mise exec -- pnpm exec nx run axm:bench:mixed-workspace-wall-clock
mise exec -- pnpm exec nx run cli:test --args=src/cli-runtime/local-tracing-inspects-complete-evidence.spec.ts
```

In a disposable checkout, renaming the mixed runner’s local reference to the outcome verifier preserved the 25-extension current update. Appending a newline to the fixture’s `axm.json` after the CLI returned and before outcome inspection made the same run exit 1 with `update/current modified accepted inputs`. This exercises the shared durable-state check after removing the duplicate in the source-resolution campaign.

A separate source diagnostic exercised the reader during development of `58cebff5d` with an all-current 25-extension fixture and the CLI at `b634b7968` on Linux x64. Seq delivered all 222 retained spans. The producer reported 305 unrecognized spans. Strict inspection exited 1 with `producer-loss`. The timing reader reported unknown instruction-walk counts and durations. Its exclusive intervals summed to the 3,454.6 ms invocation, counting 72.0 ms of concurrent provider and phase time once. For a lossless version command with four spans and five summary logs, strict inspection passed. Replacing either receipt digest with 64 zeroes produced `identity-mismatch`. Setting the summary overflow count to one produced `producer-loss`.

To replay, set `AXM_BENCH_CANDIDATE` to an absolute path to a clean checkout of the producer revision with dependencies installed. Use a running local Seq receiver with query access.

```sh
AXM_BENCH_MODE=trace AXM_BENCH_SIZE=25 AXM_BENCH_SCENARIOS=update/current \
  mise exec -- pnpm exec nx run axm:bench:mixed-workspace-wall-clock
mise exec -- pnpm run trace:inspect --receipt "$trace_root/trace/25/update/current/current/1/receipt.json"
```

Set `trace_root` to the campaign directory printed by the first command. Its `traces.jsonl` records the retained span digest, classified work evidence, interval breakdown, Registry metrics and workspace outcome. These fixture diagnostics leave the untraced candidate scorecard open.
