# Mixed-workspace source CLI latency

The campaign measures one targeted action and whole-workspace reconciliation in workspaces of 25 and 50 resolved packages. Both workspaces use the same public package bytes for each shared identity. They have six leaf kinds and two Packs. Five distinct members have no direct declaration, including a Skill shared by both Packs. The generated fixture manifest records each FQN, archive size and digest, the direct declarations, configured agent, and Registry conditions.

## Reproduce a campaign

Use separate clean source checkouts with their normal workspace dependencies installed. Set the controlling shell's working directory to the checkout containing this benchmark. Set `AXM_BENCH_CANDIDATE` to the current source checkout and `AXM_BENCH_BASELINE` to the comparison checkout. Both paths may be absolute. The checkouts supply the source CLI independently of the benchmark driver.

```sh
export NX_TUI=false NX_DEFAULT_OUTPUT_STYLE=static NX_TASKS_RUNNER_DYNAMIC_OUTPUT=false
mise exec -- pnpm exec nx run axm:bench:mixed-workspace-wall-clock
```

The target prints a fresh artifact directory. It keeps raw process output, the revision and host manifest, the fixture manifests, the schedule, one sample per line in `samples.jsonl`, and grouped medians and ranges in `summary.json`. Setup builds a settled workspace once. Each trial restores the same path, isolated home, accepted settings and lock, package materializations, and native outputs. The runner verifies each repeated starting state and outcome. Warm runs seed the exact fixture archive bytes in the content-addressed archive cache. Cold restore starts from settings and lock only, with an empty archive cache. Warm restore starts from the same workspace with a populated archive cache. Host filesystem caches are unrestricted, and the Bun transpiler cache is primed before timing.

Each timed call spawns a new Bun source CLI process, drains its output, and stops the clock at process exit. Provider recording, tracing, and work probes are disabled for these calls. Fixture setup, disposal, and evidence reads occur outside the timer. The two revisions alternate within comparable pairs. Workspace-size order reverses in the middle round. The default loopback Registry has no artificial metadata delay and delays each archive response body by 25 ms. Body delays can overlap during parallel acquisition.

The scenario schedule covers root `install`, `show`, `uninstall`, `enable`, `disable`, and targeted `update` for each extension kind, plus whole-workspace `update`, `sync`, `list` and startup. One Pack install adds four new members. Another adds one member with three already present. Removing or disabling Pack A checks the shared Skill and two exclusive members. Scoped Skill lookup and mutation, Pack lifecycle, both Pack install compositions, restore, and whole-workspace actions include a paired historical measurement by default. Each of the seven extension kinds has a targeted single-change update and whole-workspace discovery of the identical advanced archive. The original Skill cases retain the IDs `update/targeted` and `update/discover-one`. Other kinds append `-mcps`, `-subagents`, `-rules`, `-hooks`, `-knowledge`, or `-packs` to those IDs. Pack A advances from 1.0.0 to 1.0.1 with the same members and constraints on both update paths. `update/membership` advances the same Pack to 1.1.0, swaps one exclusive member, and preserves the shared member. The Skill and Pack case pairs run on both revisions by default. The other single-change kinds run on the candidate. Postconditions compare accepted versions, archive digests, materialized manifests, native activation and Pack membership.

Type-specific command aliases and specialized options have routing evidence in the [CLI screen](../workspace-observations/wall-clock-screen.csv). They do not have independent latency estimates here.

Use `AXM_BENCH_SCENARIOS` for a comma-separated list of exact scenario IDs, `AXM_BENCH_SIZE` for one size, `AXM_BENCH_ROUNDS` for repetitions, and `AXM_BENCH_OUTPUT_PARENT` for an existing destination directory. Set `AXM_BENCH_MODE=smoke` for one unpaired diagnostic rehearsal. Each run creates its own output subdirectory.

## Explain slow commands

Set up the pinned Seq client and loopback receiver using [local tracing](../../../contributing/guides/local-tracing.md). Select `AXM_BENCH_MODE=trace` and set the same scenario IDs and fixture settings. This starts new processes with tracing enabled and records external Registry requests. The runner compares each received set of span IDs to the producer receipt and saves phase timings in `traces.jsonl`. The startup-only control runs in the untraced campaign.

For each trace the accounting partitions the invocation into Registry HTTP (including body consumption), Git, remaining acquisition, validation, apply, local preparation, and remaining work. Provider intervals take priority over the phases containing them. An HTTP interval that overlaps useful local work gives an upper bound on the savings from eliminating it. Durations of instruction-discovery walks are supplementary aggregates and can overlap or nest within preparation. When the producer reports dropped spans or summary-group overflow, missing work stays in the residual and emitted walk aggregates can undercount. The receipt's startup and the balance outside the invocation complete the subprocess timeline. Traced elapsed times and observed request counts belong to their own diagnostic run.
