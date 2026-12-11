# Reproduce the source CLI latency review

Use two clean AXM checkouts with their pinned dependencies and a complete
`axm:check:workspace-routes` report. The benchmark driver can run from a third
checkout. Set the source paths and evidence inputs before starting.

```sh
export NX_TUI=false NX_DEFAULT_OUTPUT_STYLE=static NX_TASKS_RUNNER_DYNAMIC_OUTPUT=false
export AXM_BENCH_CANDIDATE=/path/to/integrated-axm
export AXM_BENCH_BASELINE=/path/to/axm-at-50ee63d
export AXM_BENCH_ROUTE_REPORT=/path/to/full-campaign/report.json
export AXM_BENCH_COMPARISON_SCREEN=/path/to/earlier-campaign/report.json
export AXM_BENCH_TIMED_REVISION="$(git -C "$AXM_BENCH_CANDIDATE" rev-parse HEAD)"

mise exec -- pnpm exec nx run axm:bench:wall-clock-screen
mise exec -- pnpm exec nx run axm:bench:mixed-workspace-wall-clock
mise exec -- pnpm exec nx run axm:bench:wall-clock-replay
```

The mixed campaign measures each scenario at 25 and 50 installed extensions.
Its output includes each fixture's declarations, Pack membership, payloads,
agent configuration and archive sizes. The screen replay uses the original
command spelling, arguments and fixture from the coverage campaign. Its
selection includes scenarios reaching two seconds in either instrumented
screen, and additional Git, path, configuration, authoring, adoption and
device-login cases. Two seconds selects investigations. The timing scorecard
assigns separate performance targets.

Both campaigns print an output directory. They start a fresh source CLI for
each sample and time from spawn through exit. All fixture setup, result
verification and evidence processing run outside that interval. Both checkout
orders occur across the default three rounds for paired scenarios. Each
result records its checkout SHA, starting inputs, process outcome and package
changes. The machine's filesystem cache is unrestricted. A cold restore
describes the AXM archive cache. The historical mixed campaign used `AXM_BENCH_ARCHIVE_DELAY_MS=25`
for archive bodies. The current default is zero. The original screen uses direct loopback with its
fixture's 100 ms archive body delay, including the case named `slow`.

To trace selected slow cases separately, set `AXM_BENCH_MODE=trace` and
`AXM_BENCH_SCENARIOS` to a comma-separated list of IDs for the chosen
campaign. The trace stage queries the configured Seq collector and verifies
the returned span IDs against the source process receipt. Each interval is
counted once in the exclusive time breakdown. `AXM_BENCH_MODE=smoke` checks
fixture execution and writes outputs for diagnosis.

After timing, export `AXM_BENCH_MIXED_SUMMARY` and `AXM_BENCH_REPLAY_SUMMARY`
as the two corresponding `summary.json` paths. Rerun
`axm:bench:wall-clock-screen` to produce `coverage.csv` and `inventory.json`
in `test-results/wall-clock-screen`. The CSV preserves all observed exits,
including refused operations and the preview that reports changes.
A shared workflow links to the related mixed scenario and keeps the original
spelling's instrumented time separate. An optional `AXM_BENCH_LIVE_SUMMARY`
uses the same summary fields and workflow IDs for live-provider seconds in
their own column. The inventory lists route flags, arguments and global flags
without a named source timing fixture.
