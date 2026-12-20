---
type: Guide
status: stable
description: Local binding of the portable repository task-interface contract to AXM's Nx, pnpm, cache, release, and host execution surfaces.
depends-on:
  - https://github.com/agentxm/axm/blob/63c26504c7728b5a84d0eb96c55514277771aa5b/agent_extensions/registry.agentxm.ai/%40craigsmitham/knowledge/product-engineering/src/engineering/repository-task-interface.md
---

# Repository task interface

The
[portable repository task-interface guide](https://github.com/agentxm/axm/blob/63c26504c7728b5a84d0eb96c55514277771aa5b/agent_extensions/registry.agentxm.ai/%40craigsmitham/knowledge/product-engineering/src/engineering/repository-task-interface.md)
is authoritative for task-interface semantics and conformance criteria. This
document binds that guidance to AXM. It records repository-specific choices,
host boundaries, and temporary gaps; it does not redefine the portable model.
A local deviation is a gap with a retirement condition, not alternative policy.

The portable guide is pinned to the accepted 2.2.0 snapshot in public repository
history. The retired bundle is no longer installed; this reference preserves the
existing contract without reintroducing that dependency. Rebinding to successor
guidance requires reviewing its semantics and the conformance checks together.

Resolved Nx configuration and executable checks own current behavior. Root
instructions and contributor guides route here instead of copying this binding.

Nx 24 selects affected tasks from their declared inputs. Keep the native task
selection enabled; do not set `affected.legacy` or `NX_LEGACY_AFFECTED`. Shared
toolchain inputs invalidate every task that consumes them, while the explicitly
global checks in the verification workflows still run for every change.

## Workflow outcomes

| Outcome                      | Evidence and boundary                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- |
| Accept an integrated change  | Required CI for the candidate revision, with affected source and applicable fresh CLI/platform checks |
| Produce reusable outputs     | Deterministic artifacts and input-bound verdicts, complete inputs and exclusive output ownership      |
| Publish a qualified release  | Exact-source CI artifact families, installation evidence and authorized publication                   |
| Detect change outside source | Scheduled fresh assurance of dependencies and supported environments                                  |
| Diagnose and recover         | Identified revision/artifact, selected scope, phase outcomes and retained failure evidence            |

Nx owns project and task graphs. Root workflows compose ordered observations
and host lifecycles. GitHub owns events, machines, credentials and required-check
aggregation. Observe generated drift before a later task can rewrite its
outputs. Whole-workspace checks stay global when project verification is
selected by an affected range. A cache hit grants no publication authority.

Measure time to an actionable failure, critical-path latency and total runner
work per landed change, including retries and warmers. Reduce repeated
graph/setup passes before adding machines or increasing concurrency; a shorter
job or higher hit rate alone does not establish an improvement.

## Local binding

| Portable role      | AXM binding                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| Orchestrator       | Nx                                                                                                       |
| Supported launcher | `pnpm exec nx`; root scripts may use the equivalent `nx` resolved by pnpm                                |
| Operation          | An Nx target such as `build`, `test`, `generate:schemas`, or `verify-source-hygiene`                     |
| Subject            | One project, every project exposing a target, or Nx's affected project set                               |
| Resolved contract  | Nx configuration after plugins, target defaults, project configuration, and package scripts are combined |
| Workflow surface   | Root `package.json` scripts invoked with `pnpm run`                                                      |
| Bootstrap boundary | The toolchain pinned by `mise.toml` and dependencies explicitly installed by pnpm                        |
| Host adapter       | CI, release, Git, and external-workspace launchers whose state Nx cannot model faithfully                |
| Diagnostic path    | Direct underlying-CLI invocation used for investigation, not equivalent repository evidence              |

Invoke a unit of work as `pnpm exec nx run <project>:<target>`. Invoke a
published workflow by its root script name. A supported target owns its command,
environment, dependencies, inputs, outputs, cache behavior, and result meaning.

## Prerequisites and platforms

The direct-target baseline is the Node, pnpm, and Bun toolchain pinned by
`mise.toml`, followed by `pnpm install` at the repository root. No environment
file, service, or container is a general prerequisite. The workspace sets
`verifyDepsBeforeRun: error`, so a command with absent or stale dependencies
fails before pnpm can install or partially mutate the checkout.

The source workspace does not advertise an `axm` package bin before the CLI is
built. Its `publishConfig.bin` supplies the compiled executable mapping when
pnpm packs the release package; dependency installation neither builds the CLI
nor links a missing build output. Use the source-CLI launchers for repository
work. Release publication still owns the build and ships the same compiled
entry point.

- Release publication runs in GitHub Actions with repository credentials and
  platform-specific tool setup.
- Windows verification uses the explicit `test-windows`, `e2e-windows`, and
  install-verification targets selected by the host workflow.
- Source-CLI invocation from another workspace is an external-workspace
  launcher and uses the absolute forms documented in
  [Development environment](../../devops/runbooks/run-source-cli.md#run-the-source-cli-against-another-workspace).

## Intent and ownership

| Intent                                                                          | Owner                                         |
| ------------------------------------------------------------------------------- | --------------------------------------------- |
| Build, lint, typecheck, test, generation                                        | The project that owns the sources or artifact |
| Executable specifications for a subject                                         | The project that owns that subject's source   |
| CLI compilation                                                                 | `cli`                                         |
| CLI end-to-end and binary/install verification                                  | `cli-e2e`                                     |
| The specification metadata contract                                             | `specification-metadata`                      |
| The capability-boundary ESLint preset                                           | `workspace-conventions`                       |
| Shared Vitest execution profile, purpose labelling, and test reporting          | `test-reporting`                              |
| Specification discovery, catalog, verdict, selection, and cross-project hygiene | `axm`                                         |
| Repository tooling, release helpers, and reports                                | `axm`                                         |
| Published package membership                                                    | `nx.json` release configuration               |

The root `axm` lint and typecheck targets include `benchmarks/` because the
published benchmark command loads those modules.

Aggregate targets such as `generate` and `e2e` are lifecycle nodes: they
perform no duplicate check and declare the work they aggregate through
`dependsOn`.

Placement infers the rest. `scripts/placement-tags-plugin.ts` derives a
library's `domain:*` tag from `packages/<domain>/<name>` and rejects a project
that authors the tag or sits outside the layout. `scripts/typecheck-plugin.ts`
attaches a `typecheck` target to every `apps/*`, `packages/*/*`, or `tools/*`
project that has a `tsconfig.spec.json`, and adds a `build` dependency only when
the project declares one, so placement plus a project's own TypeScript
configuration — not a hand-maintained list — decides whether it is type-checked
and against what. The `@nx/vitest` plugin attaches `test` from
`apps/cli`, `packages/**`, and `tools/**` `vitest.config.ts` files, and
`e2e-main` from `apps/cli-e2e`. Adding a project therefore means adding its
configuration files, not registering it in a central target.

There is no central specification project and no application harness. A
specification is a `*.spec.ts` beside the source it specifies, so its owner's
`test` target is the lane that runs it, under the same inputs, cache behavior,
and `^build` dependency as that project's ordinary tests. Boundary is a property
of the specification, not of a separate target: library contracts, including
contracts exercised by cooperating processes, stay with their owning library.
CLI process, binary, and install-boundary rules live in `apps/cli-e2e` and run
in its `e2e` targets against built artifacts. `axm` owns
only the cross-project views over that corpus — `generate:specification-catalog`,
`specification-verdict`, and `verify-source-hygiene` — plus the `test:spec`
selection wrapper, which resolves identities to owners and delegates.

Physical-boundary coordination is exercised across processes through the owning
workspace-kernel test target. Its Windows target builds the published kernel
runtime consumed by child processes before running that evidence; the macOS
workflow selects the same specification through the kernel's existing test
target. Platform selection changes the host, without creating a second owner
or bypassing the runtime prerequisite.

Execution receipts record the actual Nx project, target, configuration, and
runtime mode. Built-runtime evidence observes that target's prerequisite
artifacts, using Nx's task resolution and output expansion. The suite's own
receipts and unrelated compilation outputs do not participate. This binds
evidence to the declared task pipeline; it does not infer every runtime file
read. [Nx input semantics](https://nx.dev/docs/reference/inputs) remain the
authority for task caching.

Source invalidation remains repository-wide, including the lockfile, with a
frozen dependency installation assumed. A missing target, unresolved runtime,
or receipt without execution identity cannot establish fresh evidence; run its
owning target again. A target that consumes externally supplied artifacts
without declaring their producer cannot establish built-runtime freshness from
this receipt. Recorded platform details describe the observed host, not
unexecuted environments. These limits are separate from whether the tests
passed.

`architecture:check` cruises the source graph of the three workspace packages
and the capability roots in
[the native boundary configuration](../../tools/architecture/config.mjs), with
no prerequisite builds. Dependency-cruiser rejects file cycles, cycles between
workspace slice folders, and unresolved imports, counting type-only edges. Both
`verify:affected` and `verify:workspace` submit this global check and
`axm:unused-code` to one native Nx invocation before per-project verification.
Knip stays fresh because configuration discovery can read ignored workspace
files beyond the source hash; architecture keeps its declared cache contract. Slice isolation inside the workspace packages runs with ordinary
`lint` through
[the slice configuration](../../tools/architecture/slices.mjs).
`architecture:test` uses Node's native test runner to exercise the slice cycle
rule and the composed root ESLint configuration, and `workspace-conventions:test`
exercises the capability preset's allowed and forbidden dependencies against a
fixture workspace, both with no build prerequisite; the existing Nx constraints
remain active for every other scope.

Use the confidence ladder consistently. A focused Nx target answers one question
during implementation. Run `verify:affected` locally before merge; it checks the
current Nx affected range. `verify:pr` remains available to reproduce a
hosted verification failure locally. CI runs the source and artifact change-boundary
gate: clean and format checks, affected source verification, packed artifacts,
and affected CLI E2E. `ci` runs full-workspace source and CLI diagnostics for
automation and scheduled coverage; it is not the routine substitute for
`verify:affected`.

`verify:pr` composes that gate as `verify:pr:preflight`, `verify:affected`,
`axm:verify-artifacts`, and `test:e2e:affected`. On pull requests and selected
ordinary main revisions that require source checks, the hosted
`verify-pr-preflight` job checks the release plan and runs `verify:pr:preflight`
once for the affected range. Release preparation skips only the release-plan
check. The `verify-pr` source partitions start after that job succeeds.
Required CI checks both jobs. Each partition checks out the revision, installs
frozen dependencies and uses the same Nx base and head as the preflight.

CI exposes the source and packed-artifact phases as separate steps alongside
the CLI E2E shards. Each proposed-change partition preserves separate native
Nx profiles for the source, artifact and remaining E2E phases it runs.
Each profile describes the final Nx invocation in that phase. Step outcomes
remain the gate authority. Proposed-change prerequisites check formatting in
the affected range. Full-workspace CI retains the full formatting scan.
After changing formatter configuration or its toolchain, run the full
`format:check` locally to verify its effect on unchanged files too.

Hosted source verification uses native Nx project selection and Vitest file
shards. Proposed and full verification share the source matrix in
[CI](../../.github/workflows/ci.yml). Feature static checks run on the first
feature shard. Each shard runs its owning test target with `--shard`, retaining
prerequisite builds.
Other partitions run the complete source workflow. Global prerequisites remain
covered by those complete workflows. A dedicated CLI partition prevents the
CLI suite from serializing the remaining source work.

Each runner keeps one Nx task and two Vitest workers. Sharding changes scheduling,
not the selected tests or required outcomes: every partition must succeed for
Required CI. CLI flags participate in Nx task identity, so a shard cannot reuse
an unsharded test verdict. Results remain in separately named artifacts to
preserve each shard's JUnit, Allure, and specification receipts without filename
collisions. Required CI also retains them together in the `verification-evidence`
artifact, preserving those directories. Local workflows remain complete by default; an explicit `--exclude`
selects the final Nx phase for partition reproduction, and the owning test target
accepts Vitest's native `--shard` argument.

Each proposed-change partition starts with empty test results. Native Nx
selection identifies whether source tests or remaining E2E tests are expected.
The `architecture` and `workspace-conventions` suites run under `node:test`,
write no Allure results, and are left out of that selection.
A partition with no selected tests skips report generation; a selected partition
uses the fresh `axm:allure-report` target after execution, including a source
failure. Missing results still fail reporting for selected tests. Artifact
verification and other projects' E2E targets run once in the remaining-projects
partition. Main, scheduled, and recovery verification apply the same source
partitioning to the full workspace. Locally, `verify:pr` remains the complete
local reproduction command.

`axm:audit:dependencies` is a fresh registry-backed gate in `verify:pr:preflight`
and `ci:workspace`. It fails for high or critical advisories in production
dependencies. Those are the classes with the clearest runtime exposure; lower
severities and development dependencies are reported by the fresh
`axm:audit:report` target once in the proposed-change preflight, even if a
check after dependency installation fails. That reporting step is
nonblocking, so a newly published lower-severity advisory does not fail an
unrelated pull request. A new production high advisory can fail an unrelated
pull request; that is the deliberate detection point. Registry errors fail the
gate rather than producing a clean audit result. Neither target is cached
because the advisory database can change without a repository change.

If a production high advisory has no applicable fix or reachable exposure,
add only its GHSA ID with `--ignore` to the gate target. Record the affected
dependency path, owner, reason, and dated review trigger with that exception;
the report target must continue to show it. Remove the exception when the
review trigger is met. Do not use `--ignore-unfixable` or a workspace-wide
ignore list: either would silently accept future findings without individual
review. [pnpm audit](https://pnpm.io/cli/audit) defines the severity, production,
and advisory-ID filters.

Git secret detection has its own fresh `axm:scan-secrets` target and required CI
host job, including documentation-only changes. It scans HEAD history, staged
content, and tracked working changes. `axm:test:secret-scanning` proves native
detection and the required CI failure behavior without package builds. These
checks stay independent of the source and artifact verification jobs.
[Gitleaks operations](../../devops/tools/gitleaks.md) owns installation, exact
historical exceptions, diagnostic handling, and limits.

`axm:unused-code` uses [Knip](https://knip.dev/features/monorepos-and-workspaces)
to check first-party software for unreachable files, unused or undeclared
dependencies, unresolved imports, and stale catalog entries. Both source
verification workflows run it across the workspace before building. It has no
build prerequisite and runs fresh; an affected-project selection would miss
unused files or dependencies left behind in a provider when a consumer is
removed. Native plugins read package exports, Nx targets, and test configuration.
`knip.jsonc` adds the externally loaded and compiler-only entry points and names
the few dependency exceptions that static analysis cannot establish. Stale
configuration hints fail the check. Acquired Agent Skill packages retain their
own validation boundary.

The gate also covers unused exports and exported types in every package.
Private packages have their entry points checked too (`includeEntryExports`);
the published packages turn that off because their entry points are public API,
so only their internal module exports are checked. An export consumed only
where Knip cannot trace it carries a `@public` tag that says why: a type
dependents must name for declaration emit, a configuration file another tool
loads, or a declaration a check reads from source. Generated clients and
type-test assertions are exempt. Member and duplicate reports remain available through the same target with `--include=enumMembers,namespaceMembers,duplicates`;
review those findings against the published API before pruning. The compiler and ESLint continue to
own unused local bindings. Knip does not replace architectural dependency or
cycle enforcement.

Dependencies express prerequisite artifacts or lifecycle ordering. Callers do
not sequence a dependency already owned by a target. Host workflows may order
steps only where failure handling, credentials, platform setup, or external
state prevents faithful graph representation.

Every Vitest configuration imports its execution profile, purpose setup, and
reporters from `@agentxm/test-reporting` by name and declares the package as a
development dependency. That edge puts the package's production files in each
consumer's `^production` input, so `sharedGlobals` names no reporting file. The
package loads the specification metadata contract for the purpose setup, so the
contract project removes the edge back with `implicitDependencies` and names the
package's production input on its own `test` and `typecheck` targets instead.
Clean-checkout verification must not rely on a previously populated package
`dist` directory.

`axm:resolve-release-meta -- <tag> <sha>` checks the release identity against
the selected commit. It reads the exact Node.js, pnpm and Bun versions from
`mise.toml` in the trusted tooling checkout, including during recovery of an
older release. The installer and package verification jobs use those versions
and check out the selected commit. Both use Corepack to provide `pnpm.cmd` on
Windows. The two jobs set `COREPACK_ENABLE_PROJECT_SPEC=0` so an older
candidate's `packageManager` field cannot override the activated pnpm version.

`axm:reconcile-github-release -- <prepare|publish> <tag> <sha>` owns exact draft
GitHub Release creation and final publication with bounded state readback.
`axm:publish-bootstrap-prerelease -- <sha> <workflow-run-id> [branch-ref]` owns
immutable npm preview cohort publication. The canonical workflow permits an
explicit current-main bootstrap or an exact branch-head preview after successful
CI.

`axm:distribute-release -- <version> <tag> <sha> [--preflight]` owns artifact,
fixed-cohort npm and Homebrew publication. It depends on the workspace builds
the project graph derives through `^build`, validates the release asset set
and the exact npm cohort's deterministic packs, checks mutable owners before
publication, verifies immutable reuse and readback, and reports superseded
candidates explicitly.
It preflights the complete cohort before the first write, submits each confirmed
absent immutable coordinate once, and observes pending npm and Homebrew state
concurrently under bounded total deadlines. Terminal authorization, metadata,
integrity, and superseded outcomes are not retried. Mutable `latest` repair is
not attempted without separately supplied narrow npm authority.
Its Homebrew boundary commits the prepared formula to a fresh tap clone only
when the tap still holds the formula it prepared against; a concurrent tap
change or rejected push fails without retry.

`axm:verify-installed-package -- <npm|pnpm|yarn> <version>` installs the exact
published package in temporary global state and runs its installed executable
outside the repository, without source export conditions or workspace module
resolution. Release automation owns the platform matrix and credentials.
`axm:test` builds its graph dependencies. Its focused
tooling tests do not require unrelated packages to be built. The full-workspace
declaration guard belongs to `axm:verify-artifacts`, which builds every buildable
project, checks emitted first-party references against the owning manifests,
then verifies the complete packed release cohort. Missing build output fails
that guard instead of silently reducing its coverage.

`verify:pr` and `verify:workspace` include this artifact gate.
[Publint](https://publint.dev/docs/javascript-api)
validates the exact tarballs with warnings treated as errors, covering package
entries, declaration and module format, conditional exports, and executables.
AXM retains its own fixed-cohort coordinates, dependency closure, compiled CLI
entry, and two-pack determinism checks. The source-only `verify:affected` loop
does not pack artifacts.

Manifest normalization runs through pnpm's `beforePacking` hook after workspace
and catalog references have been resolved. It preserves condition precedence in
exports and imports and removes the workspace-only `axm-source` condition from
the published manifest; no second npm repack is involved.
These targets are uncached because they mutate or observe external state.

The release promotion target consumes the exact validated asset directory and
derives its workspace build prerequisites from the project graph through
`^build`. It starts from a clean candidate checkout after dependency installation;
the workflow does not supply separately built package artifacts. The target
owns public validator preflight before its
conditional update. It checks identity, gzip, Brotli, and Zstandard negotiation
without sending promotion credentials to the public endpoint. Representation
disagreement fails before mutation; a later invocation reads the channel again.
First-channel creation and retaining an already newer channel do not update an
existing object and keep their existing conditional-create and no-op paths.

## Local tracing workflows

`pnpm -s trace:inspect --receipt <file>` is the published read-only trace
diagnostic. It uses the repository's pinned Seq client and the CLI's public
runtime inspection contract, writes one JSON result to stdout, and fails when
producer/receiver identity or independently supplied work expectations cannot
be established. It does not build, start Seq, or establish integration
acceptance. [Local tracing](../../contributing/guides/local-tracing.md) owns
capture, inspection options, receipt interpretation, and contributor setup.

`cli-e2e:e2e-tracing` is an opt-in, uncached external-service check against a
running loopback Seq instance. It depends on `cli:compile-host`, disables
parallel task execution, and owns `test-results/cli-e2e-tracing`, including raw
receiver trees, producer receipts and independent protocol/state evidence.
It exercises source and compiled invocation through its separate Vitest
configuration. Invoke it explicitly; `test:spec` does not select this
external-service target. It is not a dependency of the ordinary `e2e` aggregate or the
main-only integration gate; ordinary host-compatible E2E selection and CI's
platform assurance remain unchanged. Passing this target establishes only its
declared tracing boundary on the observed host, not a performance budget.

## Edit-loop targets

Some targets exist to shorten the loop while a change is being made. They are
uncached, write no receipts, and are not evidence; the owning `test` or `e2e`
target still decides acceptance.

| Target or workflow | What it runs                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `cli:test:screen`  | The terminal screen, prompt, gallery, and renderer-conformance tests from source                 |
| `pnpm lab`         | The terminal design lab from source: browse, view, paint, play, run, and accept gallery fixtures |

The lab is a root workflow rather than an Nx target because it is
interactive and long-lived: it owns the terminal, restarts itself under
`--watch`, and has no inputs or outputs to cache.
[Terminal UX development](../../contributing/guides/terminal-ux.md) describes
its commands.

Every Vitest run ends with a plain `FAILED TESTS` block naming each failed
test, its file, and the first line of why, so the last lines of a failing log
say what failed. Workers receive the canonical temporary directory, because
tests compare the directories they create with the canonical paths the product
reports and macOS's default temporary directory is a symlink. A workstation
keeps transformed modules on disk between runs and reports tests slower than
five seconds instead of failing them; the timeout itself is shared with CI.

## Cache, freshness, and evidence

Deterministic tasks may be cached only when their resolved inputs cover every
source, configuration, tool, environment value, and dependency output that can
change the result, and their outputs have one owner. Git-history checks,
benchmarks, release mutations, artifact/download operations, external install
verification, and projection observations run fresh.

The help-topic generator declares prerequisite schemas and generated Markdown
through `dependentTasksOutputFiles`, so Nx hashes their contents after their
producers finish.

The root command tests use the runtime prepared by `axm:test` and pass
`--excludeTaskDependencies` to its nested release metadata target invocation.
Rebuilding those prerequisites inside a concurrent test wave can
delete `dist` files while another project imports them. The tests disable cache
reuse for the nested invocation and check that the prepared runtime file keeps
its inode and modification time. The standalone targets declare `^build`;
`axm:test` satisfies those prerequisites before the command tests execute.

Separate Nx invocations do not share a task graph. Library `build` targets
compile with `@nx/js:tsc` and `clean: true`, so every run deletes its `dist`
before writing it. Two overlapping invocations that both schedule the same
build — a focused test and a typecheck that each need `workspace-kernel:build`, for
example — race on that directory: one fails with `ENOTEMPTY` while removing it,
or a dependent typecheck reports `TS6305` for declarations that are briefly
absent. Run such invocations one after another, or submit their targets in one
invocation (`pnpm exec nx run-many -t typecheck test -p cli workspace-kernel`) so Nx
builds the shared prerequisite once. Output cleaning stays on because it keeps
deleted sources from surviving in `dist`.

Cached test outputs are evidence from the execution that originally produced
their task hash. A cache replay is the same input-bound verdict, not a new
execution on the restoring host. Broad verification submits lint, typecheck,
build, test, and repository checks to one Nx graph so graph-owned dependencies
and valid reuse replace manually serialized build phases. Required CLI E2E leaf
targets remain non-cacheable, while their deterministic compiled-artifact
prerequisites may be restored. Main E2E runs as two native Vitest shards plus a
separate binary/install partition with isolated reports.

Each Vitest invocation replaces its suite's Allure results when the reporter
initializes. Allure's native reporter otherwise appends files, which would let Nx
cache results from earlier invocations alongside current tests. Configuration
discovery does not remove results; sibling suites keep their own output ownership.

The `ci:workspace:report` host workflow starts with an empty generated
`test-results` directory. Nx then restores selected cached suite outputs or executes their
targets. [Allure's native `run` command](https://allurereport.org/docs/v3/generate-report/)
collects those outputs, generates the report even when verification fails, and
preserves the command's failure status. Clearing outputs is necessary because
native `run` ignores initially existing files: a cache hit whose outputs are
already present would otherwise produce an empty report. Results from unselected
suites are excluded. This clears generated evidence, not the Nx task cache.
Direct `axm:allure-report` replaces its generated report directory and remains a
diagnostic view of the results present on disk. It does not claim a new execution
or a complete verification workflow.

`generate:check` reads the resolved project graph once, follows local generator
dependencies, and scopes comparison to their declared outputs, which Nx's own
output interpolation resolves. Ownership stays explicit: a generate target that
declares no `outputs` owns nothing, and a declared output whose tokens do not
resolve fails the check rather than narrowing its scope. It copies the
tracked and nonignored workspace view into a disposable snapshot, regenerates
there, and compares content, executable modes, symlinks, additions, and
deletions without mutating the developer's index or working tree. After it
reports drift, `pnpm run generate` regenerates every owned output. `sync:check`
separately uses Nx's native synchronization check for Nx-owned synchronization.

Specification evidence records whether runtime code was loaded from `source`
or `built` artifacts. Freshness compares the recorded runtime digest with the
same mode: source executions track their source inputs and built executions
track package `dist` outputs. A source receipt is therefore not invalidated by
irrelevant build artifacts, while neither mode can satisfy evidence recorded
for the other runtime boundary.

Consumers receive read-only credentials; only the protected successful-main
producer can write remote results. Missing configuration and untrusted fork
runs do not enable remote access. Scheduled source assurance bypasses both Nx
caches. Cache service availability is not a correctness requirement: explicit
bypass must preserve ordinary execution and all required gates.

Toolchain inputs include the `mise.toml` runtime pins, the installed Node.js and
Bun versions, the pnpm workspace and pnpmfile policy, and the host platform. Nx
hashes imported external packages and their transitive versions alongside each
target's tool dependencies. The root lockfile is not an additional global task
input; unrelated lockfile changes can retain hits. Each
`cli:compile-<platform>-<architecture>` target owns one release binary.
`cli:compile-host` depends on its host's platform producer and copies that
binary into its separately owned staging directory. `cli:compile` coordinates
all platform producers; E2E, binary smoke, and installation leaves still run
fresh. A restored entry is trusted only as a deterministic result for its Nx
hash. Package-store caches supply dependencies, not task verdicts. Exact-SHA
verified CI artifacts remain the release authority; task-cache presence is
insufficient.

[Nx in AXM](../../devops/tools/nx.md) owns client setup, bypass and native
profiling. [Reproduce AXM Linux CI](../../devops/runbooks/reproduce-linux-ci.md)
owns diagnosis and restoration proof. Workflow configuration owns producer
selection and platform warming; it does not redefine cache eligibility.

## Integration checks

Commits and non-main pushes have no verification hooks. The destination-main
pre-push hook invokes `verify:integration` against the advertised remote base and
clean checked-out candidate. The Git host adapter owns ref identity, fast-forward
validation, and pre/post verification cleanliness; Nx owns source checks and
input-bound cache reuse. `verify:integration:source` in `package.json` owns the
check inventory. The [integration runbook](../../devops/runbooks/integrate-changes.md)
owns handoff, applicable runtime evidence, failure recovery, and GitHub controls.

The local integration gate and the proposed-change gate deliberately differ.
The local gate verifies source and affected E2E on the integrating workstation;
hosted CI adds registry-backed audit, packed-artifact, and version-plan evidence.
`verify:pr` reproduces the hosted source, artifact, and E2E phases locally, not
every hosted job.

| Check                                     | `verify:integration` (pre-push to main) | `verify:pr` (local reproduction) | Hosted proposed-change CI                                | Why the gates differ                                                                   |
| ----------------------------------------- | --------------------------------------- | -------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `check:commit-history`                    | Yes                                     | No                               | `commit-history` job                                     | A host boundary over the pushed range, not part of the source workflow                 |
| `axm:scan-secrets`                        | Yes                                     | No                               | `secrets` job, with `axm:test:secret-scanning`           | Independent of source selection; CI scans every change in its own job                  |
| `format:check:affected`                   | Yes                                     | Yes                              | `verify-pr-preflight`                                    | Same check                                                                             |
| `verify:clean`                            | Yes                                     | Yes                              | `verify-pr-preflight`                                    | Same check                                                                             |
| `axm lint --staged --strict` (source CLI) | Yes                                     | No                               | No; only `axm:lint-bundled-skill` runs                   | Local-only today                                                                       |
| `verify:affected`                         | Yes                                     | Yes                              | `verify-pr` source partitions                            | Same checks; CI partitions and shards them                                             |
| `axm:audit:dependencies`                  | No                                      | Yes                              | `verify-pr-preflight`                                    | Registry-backed advisory evidence; CI is its detection point                           |
| `axm:audit:report`                        | No                                      | No                               | `verify-pr-preflight`, nonblocking                       | Hosted-only report                                                                     |
| `release:plan:check`                      | No                                      | No                               | `verify-pr-preflight`, skipped for release preparation   | Hosted-only today                                                                      |
| `axm:verify-artifacts`                    | No                                      | Yes                              | `verify-pr` remaining-projects partition                 | The local gate is source-only and does not pack artifacts                              |
| Affected E2E (`test:e2e:affected`)        | Yes                                     | Yes                              | `verify-pr` for other projects; `verify-e2e` for the CLI | Same selection locally; CI splits CLI E2E into its own shards when the change needs it |

`axm:lint-bundled-skill` is an affected target inside `verify:affected`, so it
runs in all three; the hosted `extension-lint` job additionally runs it when
the classifier selects it. Classifier-selected host jobs for workflow security,
the specification verdict, documentation patch integrity, and native platforms
have no local-gate counterpart. The hosted `documentation` job also runs
`axm:test:documentation`, because a documentation-only change selects no source
verification. That target runs the two `axm:test` files that hold Markdown to
the command surface and the specification corpus and depends only on the
builds the run loads, which `check:ci-toolchain` derives from the imports of
those files, their Vitest configuration, and the setup and reporter files it
loads by path. It reports to its own `test-results/scripts-documentation`
suite, so a run leaves the `axm:test` receipts in place. Locally the files run
with the rest of `axm:test`, so no gate names both targets. Changing a cell changes `package.json` or
[CI](../../.github/workflows/ci.yml) and this table together.

## Entrypoints and host adapters

Root scripts are limited to same-intent aliases, bounded composites, bootstrap
launchers, and host adapters. These boundaries are intentional:

| Boundary                                                        | Reason                                                                                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `axm` and `axm:local`                                           | Launch the source CLI, optionally against an external workspace                                                                 |
| `classify:ci`, `resolve:release-source`, `check:commit-history` | Run before workspace dependencies exist; their host jobs lower `verifyDepsBeforeRun` to `warn` only for these source-only tasks |
| `test:spec`                                                     | Resolve an exact subject, then invoke the target that owns the evidence                                                         |
| `ci:workspace:report` through `scripts/with-allure-report.sh`   | Generate evidence even when the preceding gate fails; an Nx dependent would be skipped                                          |
| `verify:integration`                                            | Verify the exact Git candidate and remote base before updating main                                                             |
| release workflow platform steps                                 | Hold credentials, GitHub release state, and platform matrices outside Nx                                                        |

Automation invokes targets directly unless it needs one of these host
semantics. Direct Vitest, TypeScript, ESLint, Prettier, or Bun invocation is not
equivalent evidence when a supported target or workflow exists.

The `axm` and `axm:local` launchers activate Bun's repository-only
`axm-source` export condition. Every publishable runtime workspace-package
export maps that condition to TypeScript under `src`, while its normal
`default` continues to map to JavaScript under `dist`. A source CLI therefore
resolves transitively to source without requiring or trusting ignored build
artifacts; installed and published consumers retain the artifact boundary.

## Workflow membership

- Target presence owns project membership for ordinary `run-many` and affected
  workflows.
- Resolved `dependsOn` owns task ordering.
- `nx.json` release configuration owns published-package membership.
- A bounded root composite owns its stages; callers invoke it rather than copy
  those stages.
- CI owns job topology, platform matrices, credentials, and always-run report
  collection, but not a second repository task graph.
- The change classifier publishes the required job list; the aggregate
  `required` job only reads results. Native compiled-binary verification
  joins relevant PR and main verification. Release artifact uploads
  remain exclusive to canonical release commits.

## Gaps

| Gap                                                                          | Current risk                                                              | Retirement condition                                                                                                               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Cached Allure and JUnit results preserve the originating host and timestamps | A restored report can be mistaken for a current execution                 | Reports carry execution and replay provenance, or evidence-producing tasks run fresh                                               |
| Root workflow names overlap (`ci`, `ci:workspace`, `verify:*`)               | Callers must translate among similar gates and their membership can drift | One deterministic repository gate and one affected form own source verification; host workflows compose explicit external evidence |

## Enforcement

`check:ci-toolchain` verifies the contracts that must hold on every change:
the pnpm pin agrees across `mise.toml`, `packageManager`, and the pnpm on
`PATH`; every `engines.node` declares one floor, with the `mise.toml` Node pin
on that major line at or above it and the catalog `@types/node` on the same
major; the publish verifier jobs take Node, pnpm, and Bun from the release
toolchain; the pnpm workspace supply-chain policy and its exceptions match the
lockfile; proposed-change jobs keep their preflight, cache, audit, and
release-plan wiring; the sharded hosted source steps select exactly the
`verify:affected` and `verify:workspace` targets; and every component of the
E2E aggregate runs exclusively and has a partition in the CI matrix. Repository tooling tests verify hooks,
release helpers, source hygiene, the source export invariant, explicit
dependency preparation, the root `verify:*` compositions, and caller
relationships: every root script is invoked by a workflow, hook,
`verify-integration.sh`, another root script, or a documented `pnpm` command
line, so a script without a caller is removed rather than kept as an alias.
The uncached `axm:source-cli-smoke` target runs before builds in `verify:clean`,
proving that the source launcher starts without workspace `dist`.
Task-interface conformance additionally inspects the resolved Nx graph and
exercises clean-checkout invocation, argument and freshness forwarding, cache
invalidation and restoration, output ownership, affected selection, host
boundaries, and report provenance.

Changes to `package.json`, `nx.json`, project targets, wrappers, hooks, or
automation must update the binding and its executable conformance evidence in
the same change.
