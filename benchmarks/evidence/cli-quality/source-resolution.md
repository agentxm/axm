# Source resolution performance review, 2026-12-11

The comparison used two compiled Darwin ARM64 binaries on the same Apple M4 Pro. Both started from `1a649a01499beaa9b501e9e16952a90e310dce2d`. The candidate includes the uncommitted source changes. Binary digests, individual launch-to-exit observations, server request schedules, outcome digests, and the full scorecards are in the [measurement record](source-resolution.json).

## Wall clock

Each comparison alternated the binary order across five pairs. Every observation launched a fresh process after restoring equivalent workspace state. Timing excludes setup and verification. Client tracing and server recording were off during timed trials. Filesystem caches were unrestricted. Registry trials used the standing moderate profile, 50 ms each way, one agent, warm verified archives and 50 extensions. The Git fixture used a cold AXM home and checkout each time and imposed 120 ms per connection to a loopback Git daemon.

| Scenario                      | Baseline median (range), s | Candidate median (range), s | Median paired saving, s |
| ----------------------------- | -------------------------: | --------------------------: | ----------------------: |
| All-current update            |        2.321 (2.288–2.347) |         1.573 (1.561–1.590) |                   0.757 |
| All-current update preview    |        1.627 (1.575–1.632) |         0.898 (0.877–0.915) |                   0.714 |
| Cold update, two Git packages |        0.980 (0.975–0.993) |         0.786 (0.784–0.831) |                   0.194 |

## Registry

Update now enumerates selected declarations once. Resolution submits their metadata identities together to the current Registry read phase. The phase retains the endpoint, credential generation, request policy and 100-item limit. The selected Pack manifests supply the next wave of member identities. Version constraints, publisher checks and exact-content admission still run at their original decision points.

| Workspace and operation | Baseline metadata batch sizes | Candidate metadata batch sizes | Exact admission batch sizes, candidate |
| ----------------------- | ----------------------------- | ------------------------------ | -------------------------------------- |
| 25 update current       | 2, 5, 1, 4, 4, 3, 4, 2        | 20, 5                          | 1, 1, 1, 1, 4, 4                       |
| 25 update membership    | 2, 5, 1, 4, 4, 3, 4, 2        | 20, 5                          | 1, 1, 1, 1, 1, 1, 10, 10               |
| 25 update preview       | 2, 5, 1, 4, 4, 3, 4, 2        | 20, 5                          | 1, 1, 1, 1                             |
| 50 update current       | 2, 5, 5, 8, 8, 7, 8, 7        | 45, 5                          | 1, 1, 1, 1, 1, 1, 1, 1, 8, 8           |
| 50 update membership    | 2, 5, 5, 8, 8, 7, 8, 7        | 45, 5                          | 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 14, 14   |
| 50 update preview       | 2, 5, 5, 8, 8, 7, 8, 7        | 45, 5                          | 1, 1, 1, 1, 1, 1, 1, 1                 |

The two metadata requests reached the server 117 ms apart on the 50-extension current update. Eight individual exact admissions then ran in overlapping groups, followed by two eight-item admission batches. The observed process saving already accounts for overlap. Adding the durations of parallel requests would overstate it.

Both AXM producers reported unrecognized spans, and the strict trace inspector returned `producer-loss` for both 50-extension current updates. The elapsed-time comparisons use untraced processes. Request counts, sequence and overlap come from the independent Registry server. The Git transfer proof uses server packets and Git’s own process trace. Detailed AXM span attribution remains incomplete.

The remaining metadata dependency costs roughly one 0.100 s network round trip at this profile. A future Registry contract could accept a Pack selector and return metadata for the active, visible dependency closure alongside the selected Pack manifest, under the same caller authority and selection policy. Its scope would need explicit request-size and continuation rules. The estimate assumes the closure fits and the server can compute it without equivalent extra delay. The existing contract already meets the current-update target.

Both widths used two overlapping Packs, including a membership change that replaced one exclusive Skill. Baseline and candidate agreed on every trial’s selected package versions and contents, lock decisions, projection outcomes and plan unit states. Preview preserved the original lock and settings. The fixture reversed response order. In the unavailable-Pack case only the other Pack’s reachable members were requested. A competing publisher blocked noninteractive apply and preserved the lock. The Registry client tests exercised 101 mixed identities in requests of 100 and 1 and distinct access generations.

## Git

The Git provider holds checkouts for one operation and indexes the observed commit under the same URL, transport authority and filesystem. Update resolved the moving ref once. Discovery and materialization acquired one exact revision for a Skill and Hook in separate package directories. The baseline served 3 packfiles totaling 2,934 object bytes. The candidate served 1 totaling 978. Per-package commit and tree checks still run before use.

The interactive diagnostic advanced the branch at the approval prompt. No objects crossed the wire during apply. Both lock rows and every installed file matched the reviewed commit. A new update installed the advanced commit. Exact restore used the locked commit after the remote branch moved back. Unchanged sync produced no Git process or connection. Provider tests also deny a second transport context without access and check scratch cleanup on success, failure and interruption.

The earlier 1.156 s live-provider fetch was an opportunity estimate. The controlled Git saving above applies to the stated connection delay and payload. This campaign made no live-provider timing claim.

## Full compiled scorecard

- Baseline passed 67/69 case ceilings and 27/28 growth comparisons across 219 timed observations.
- Candidate passed 67/69 case ceilings and 27/28 growth comparisons across 219 timed observations.

| Miss in either run or changed verdict |       Baseline |      Candidate |   Target |
| ------------------------------------- | -------------: | -------------: | -------: |
| update/current/moderate/50 (median)   |  2.364 s, miss |  1.650 s, pass |  2.000 s |
| sync/restore-warm/direct/50 (median)  |  2.155 s, miss |  2.287 s, miss |  2.000 s |
| sync/restore-cold/direct/50 (median)  |  2.213 s, pass |  2.318 s, miss |  2.250 s |
| install/hooks/direct (growth)         | 117.5 ms, miss | 112.3 ms, miss | 100.0 ms |

Cold restore crossed its ceiling on the full run. To check whether that slowdown repeated, the same scorecard reran just the two direct restore cases in baseline/candidate then candidate/baseline blocks. Each block regenerated the equivalent fixture. The scorecard adds trials near a ceiling. These observations are separate from the official verdicts.

| Supplemental restore | Baseline median (range)    | Candidate median (range)   |
| -------------------- | -------------------------- | -------------------------- |
| sync/restore-warm    | 2.055 s (2.032–2.136, n=6) | 2.036 s (2.014–2.049, n=8) |
| sync/restore-cold    | 2.111 s (2.080–2.156, n=6) | 2.068 s (2.054–2.092, n=6) |

The controlled repeats did not reproduce the full-run cold restore slowdown. Warm restore remains close to or above its 2.000 s ceiling. No restore speedup is attributed to source selection.

## Reproduction and ownership

Use the repository’s `cli:compile-host` target at the baseline revision and retain its binary outside the build output. Run `pnpm run bench:quality` for each checkout. On the candidate, set `AXM_BINARY_SOURCE=compiled` and `AXM_BASELINE_BINARY` to that retained binary, then run `pnpm exec nx run axm:bench:source-resolution`. The target prints the comparison directory. Diagnostic round 0 and timed rounds 1–5 are stored separately.

Features using configured workspace update receive cross-kind Registry batching automatically. Features using the Git source provider in the operation lifecycle receive shared checkouts and scoped cleanup. Neither change grants write authority. The transaction still owns destination changes and rollback.

The repository’s `pnpm run verify:affected` workflow passed, including architecture and unused-code checks and the affected targets for nine projects. Nx reused 37 of 63 target results in the affected phase.
