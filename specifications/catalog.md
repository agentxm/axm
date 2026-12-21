# AXM specification catalog

Generated from specification metadata discovered across every authored
project by `scripts/specification-catalog.ts`. Do not edit by hand: run
`pnpm run generate` after a specification change. This catalog lists every
requirement specification whether or not its implementation currently
passes; execution evidence lives in test results, never here. Every
specification in this catalog is normative: a specification on `main` is
accepted authority, and merging the change that adds, revises, or removes
one is the acceptance decision. Requirements are organized by meaning, not
by location: by their role in the product contract (product behavior,
programmatic interfaces, supporting system behavior), then by the first
product goal each names as its primary goal, then by review class. Each
entry names the project that owns its canonical source file and links it;
the requirement identity is stable and independent of that path.

## Product behavior

### Goal: actionable-diagnostics

People and agents can understand invalid workspace state and recover it through ordinary commands without a repair workflow.

#### Functional

##### A request naming an unsupported coding agent is refused with corrective guidance

- Requirement: `cli/agents/capabilities/rejects-unknown-agent`
- Owner: `workspace-features`
- Statement: When a membership or capability request names a coding-agent identifier outside the configurable catalog, AXM shall refuse it before any membership change or report is produced and shall name the nearest supported identifier, or how to list the supported identifiers when none is close.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/core/workspace-features/src/configuration/membership/validate-agent-ids.ts`, `cli/agent-selection-is-membership-or-filter`
- Open questions: cli/agent-selection-is-membership-or-filter separately refuses an unsupported id supplied through the --agent option at parse time; whether that rule should cite this one as the authority for corrective guidance, or stay a distinct parse-time rule, is undecided.
- Source: [`packages/core/workspace-features/src/configuration/membership/rejects-unknown-agent.spec.ts`](../packages/core/workspace-features/src/configuration/membership/rejects-unknown-agent.spec.ts)

##### A blocked approval or an unsettled retry names a recovery the command line will accept

- Requirement: `cli/approval-required-names-a-valid-recovery`
- Owner: `cli`
- Statement: When an apply stops as approval required, its recovery shall name the approval its route supports — a replay carrying the advance-approval flag where the route offers one, otherwise an interactive rerun without machine or non-interactive switches — and when an apply leaves units unsettled that a rerun can change, its retry shall replay the invocation as typed, narrowed to the unsettled units where the route has a selector to name them; every named command shall carry the invocation's real locator, selector, and flags, shall parse on the real command line, and a request whose values cannot be replayed safely shall describe the recovery without echoing those values.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The CLI composes the recovery command and the registered parser decides whether it is admissible; both are reachable in process. The built-CLI replay of the emitted command is bound evidence at apps/cli-e2e/src/approval-required-recovery.e2e.test.ts.
- Methods: example, contract
- Derived from: `cli/lockfile-rejections-name-recovery-routes`, `cli/confirmation-flags-have-a-supported-purpose`, `apps/cli-e2e/src/approval-required-recovery.e2e.test.ts`
- Limitation: These replays use inert values without shell quoting; the interactive-only recovery is parsed through its complete registered branch with an observing handler and does not establish terminal prompt behavior. Retires when: Add quoted recovery values and an interactive terminal replay through a supported process harness; existing confirmation specifications continue to own prompt behavior.
- Limitation: The activation and partial-install examples compose the recovery from the invocation the adapter records and the units the kernel reports, because no in-memory fixture makes an activation ask for approval or makes one selected extension fail retryably while another installs. Retires when: Add a fixture that fails one selected extension with a retryable failure, then drive the install handler end to end and replay its retry line.
- Additional evidence: process via [`apps/cli-e2e/src/approval-required-recovery.e2e.test.ts`](../apps/cli-e2e/src/approval-required-recovery.e2e.test.ts) — Only a real command line shows that the emitted recovery parses and, when run, produces exactly the transition it promised while leaving unrelated workspace content alone.
- Source: [`apps/cli/src/root/shared/approval-required-names-a-valid-recovery.spec.ts`](../apps/cli/src/root/shared/approval-required-names-a-valid-recovery.spec.ts)

##### Authentication settings links follow the selected Registry

- Requirement: `cli/authentication/settings-links-follow-the-selected-registry`
- Owner: `registry-access`
- Statement: AXM shall derive authentication and trusted-publisher settings links from the selected Registry's paired web origin, keeping development and custom Registry recoveries on their own web surfaces.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/supporting/registry-access/src/authentication/settings-links-follow-the-selected-registry.spec.ts`](../packages/supporting/registry-access/src/authentication/settings-links-follow-the-selected-registry.spec.ts)

##### A delegating operation narrates the external work it hands off

- Requirement: `cli/delegated-operations-narrate-external-work`
- Owner: `cli`
- Statement: An operation that delegates work to an external tool shall publish one unit for each command it delegates, nested under the unit that delegated it, and shall publish a wait naming its blocking class and subject for each poll that blocks on that tool, so the delegated work is observable while it runs rather than only after it settles.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `cli/machine-progress-events-follow-the-lifecycle-schema`
- Limitation: The conditional wait narration obligation has no product polling witness after upgrade stopped polling publication. Retires when: A command that polls an external tool supplies an event-log example for waiting and completion.
- Limitation: Upgrade is the only delegating operation this specification exercises; another command that delegates to an external tool is covered by the statement but not yet by an example. Retires when: A second command delegates to an external tool and its event log is added to this specification.
- Source: [`apps/cli/src/root/upgrade/delegated-operations-narrate-external-work.spec.ts`](../apps/cli/src/root/upgrade/delegated-operations-narrate-external-work.spec.ts)

##### A refusal a signed-in person can hit never suggests signing in

- Requirement: `cli/denials/only-being-signed-out-suggests-signing-in`
- Owner: `registry-client`
- Statement: When the Registry forbids an operation, AXM shall render the refusal from its wire code, offer at most one recovery, point a credential the operation does not admit at the kind it does admit, fall back to the Registry's own title and detail for a code it carries no recovery for, and never suggest signing in.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `packages/supporting/registry-client/src/translate.ts`
- Source: [`packages/supporting/registry-client/src/only-being-signed-out-suggests-signing-in.spec.ts`](../packages/supporting/registry-client/src/only-being-signed-out-suggests-signing-in.spec.ts)

##### A plan-limit refusal preserves its upgrade link

- Requirement: `cli/denials/plan-limit-refusals-preserve-upgrade-links`
- Owner: `registry-client`
- Statement: When the Registry refuses publication or a visibility change because a plan limit was reached, AXM shall offer the HTTP or HTTPS upgrade link in that refusal's details as the recovery and shall not turn a missing or invalid URL into a link.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/supporting/registry-client/src/plan-limit-refusals-preserve-upgrade-links.spec.ts`](../packages/supporting/registry-client/src/plan-limit-refusals-preserve-upgrade-links.spec.ts)

##### Quiet takes precedence over debug and verbose diagnostics

- Requirement: `cli/diagnostic-controls-select-the-requested-detail`
- Owner: `cli`
- Statement: For human error diagnostics produced after command flags have been parsed and the command runtime initialized, AXM shall select quiet before debug before verbose before ordinary detail, with --quiet or -q requesting quiet, --debug or AXM_DEBUG requesting debug, --verbose, -v, or AXM_VERBOSE requesting verbose, and only the environment values 1 and true enabling those requests.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The registered parser decides which flag spellings a command admits, and the production verbosity resolver decides which detail a parsed request selects; both are reachable in process, and the built-CLI rendering of that detail is bound evidence at apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts.
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/environment.md`, `apps/cli/src/cli-flags/index.ts`, `apps/cli/src/runtime.ts`, `apps/cli/src/cli-runtime/runtime-envelope.ts`, `apps/cli/src/app-error/render.test.ts`, `apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts`
- Open questions: What diagnostic selection is promised for failures before parsed command runtime initialization, including raw arguments after -- and parser failures?
- Limitation: These examples distinguish detail levels through the resolver and one production settings-error path. They do not prescribe exact cause text, stack frames, log messages, logger severity names, or every flag and environment combination. Retires when: Add distinct producer or combination evidence when a reviewed source reveals behavior not distinguished by these examples.
- Additional evidence: process via [`apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts`](../apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts) — Only a real process shows the selected detail reaching rendered stderr: the built CLI parses the global flags itself, reads the environment it was given, and renders cause and stack through the production error screen.
- Source: [`apps/cli/src/cli-flags/diagnostic-controls-select-the-requested-detail.spec.ts`](../apps/cli/src/cli-flags/diagnostic-controls-select-the-requested-detail.spec.ts)

##### A failure reads the same whether a command or a plan step reports it

- Requirement: `cli/failures-render-identically-on-direct-and-plan-paths`
- Owner: `cli`
- Statement: A request that requires missing workspace initialization shall be a usage refusal with setup recovery on both direct and plan paths. A typed failure shall report the same category, exit code, title, detail, structured problem, recorded evidence, and stated recoveries, each recovery's command addressed to the scope it runs in, whether it surfaces directly at the command boundary or settles a plan step.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The two paths share only the kernel's rendering of the typed failure and diverge where the envelope is built, so each row compares their printed output in process: the direct column is the runtime's classification of a failure the workspace boundary addressed to its scope (exit code and machine error document); the plan column is an applied one-unit plan resolved by the plan pipeline over a temporary workspace and written by the plan-family renderer (exit code and plan result document).
- Methods: decision-table, example
- Derived from: `apps/cli/src/app-error/conversions.test.ts`, `apps/cli/src/app-error/conversions/extension-materialization.test.ts`
- Assumptions: Where a failure states no recovery, the command boundary offers its category's generic recovery and a plan offers the command's own route; cli/non-success-results-name-a-fitting-recovery owns the plan's choice, so only stated recoveries are compared.; An operation's message names the failed unit's settled message; the failure's own sentence is the unit's error message, which the plan result carries at verbose detail.
- Limitation: Inputs appear only in human output and are compared on the failure each human renderer is handed, not on painted text; the plan-family human render does not list them. Retires when: Compare painted text once the plan-family human render lists a failure's inputs.
- Limitation: A selection the terminal could not obtain renders the terminal interaction's own guidance when that interaction supplied it; selection happens before any plan exists, so no plan step carries it. Retires when: Bind a plan-step example here if extension selection ever runs inside a plan.
- Source: [`apps/cli/src/failures-render-identically-on-direct-and-plan-paths.spec.ts`](../apps/cli/src/failures-render-identically-on-direct-and-plan-paths.spec.ts)

##### Help lists the available topics and how to read them

- Requirement: `cli/help/lists-available-topics`
- Owner: `cli-e2e`
- Statement: When invoked without a target, help shall list every bundled topic with a description and an invocation for reading a topic.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI emits its topic index; an independent inventory of published Markdown and schema sources detects missing, duplicate, and extra entries.
- Methods: contract, example
- Derived from: `apps/cli/help/README.md`, `apps/cli/src/root/help/command.test.ts`
- Source: [`apps/cli-e2e/src/help/lists-available-topics.spec.ts`](../apps/cli-e2e/src/help/lists-available-topics.spec.ts)

##### Help returns the requested topic or command guidance

- Requirement: `cli/help/returns-requested-topic-or-command`
- Owner: `cli-e2e`
- Statement: When help names a published topic or supported command path, AXM shall return that content or command help, and shall reject an unknown target with an invocation that lists available topics.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: process; selection: per-change
- Boundary rationale: Built CLI calls verify target parsing, published source content, equivalent nested command help, and execution of the recovery invocation.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/help/command.ts`, `apps/cli/src/root/help/command.test.ts`
- Open questions: Which target takes precedence when a single word names both a topic and a command? These examples do not establish that collision policy.
- Source: [`apps/cli-e2e/src/help/returns-requested-topic-or-command.spec.ts`](../apps/cli-e2e/src/help/returns-requested-topic-or-command.spec.ts)

##### An inventory states a value every row shares once, in its summary

- Requirement: `cli/inventories-state-uniform-columns-once`
- Owner: `cli`
- Statement: An inventory shall put its summary before its rows, whether grouped or flat. When every row of an inventory with two or more rows holds the same value in a column whose view states a shared form, the inventory shall omit that column from its table and shall state that form once in its summary, after the inventory's own facts and before what needs attention.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Boundary rationale: An inventory document is a pure function of its rows and columns, so the whole obligation is decided in memory.
- Methods: example
- Derived from: `cli/tables-keep-rows-scannable`
- Assumptions: A view may state no shared form for a value that goes without saying, such as observing nothing; the column still leaves the table.
- Source: [`apps/cli/src/screen/inventories-state-uniform-columns-once.spec.ts`](../apps/cli/src/screen/inventories-state-uniform-columns-once.spec.ts)

##### A ledger groups each finding with its details and sets its totals apart

- Requirement: `cli/ledger-row-spacing`
- Owner: `cli`
- Statement: A ledger shall leave one blank line before folded totals and between independent rows when either spans multiple lines, keeping consecutive single-line entries, nested pack members and each row's explanation together.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Boundary rationale: The rendered lines expose the spacing at each terminal width.
- Methods: example
- Derived from: `cli/ledger-width-relocates-values`
- Source: [`apps/cli/src/screen/ledger-row-spacing.spec.ts`](../apps/cli/src/screen/ledger-row-spacing.spec.ts)

##### A ledger moves a value it cannot lay out; it never removes one

- Requirement: `cli/ledger-width-relocates-values`
- Owner: `cli`
- Statement: When an operation ledger cannot lay a column out at the available width, each non-empty value of that column shall appear beneath its own row, so that no value present at a wider width is absent at a narrower one; a value marked as one a person copies shall appear whole, never cut, split, or hyphenated, on a line of its own where it does not fit beside its row.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Boundary rationale: The painter is a pure function from a document and a terminal width to lines, so the whole obligation is decided in memory.
- Methods: property, example
- Derived from: `cli/ascii-human-output-preserves-content`, `cli/non-tty-output-is-plain-and-unpadded`
- Source: [`apps/cli/src/screen/ledger-width-relocates-values.spec.ts`](../apps/cli/src/screen/ledger-width-relocates-values.spec.ts)

##### Authored skills are excluded from unowned agent output findings

- Requirement: `cli/lint/authored-skills-are-not-agent-output`
- Owner: `workspace-features`
- Statement: When a skill package has a valid manifest matching its path identity at its authored package path, lint shall exclude that package from unowned agent output findings whether or not it is declared and regardless of activation or configured agents, while continuing to report unowned native content and invalid package lookalikes.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: A real workspace holds the source package and overlapping native agent directory; production lint observes its ownership and normal/strict outcomes without mutating it.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/lint.e2e.test.ts`](../apps/cli-e2e/src/lint.e2e.test.ts) — Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/authored-skills-are-not-agent-output.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/authored-skills-are-not-agent-output.spec.ts)

##### Lint fix requires known ownership and unambiguous content

- Requirement: `cli/lint/fix-repairs-only-determined-state`
- Owner: `workspace-features`
- Statement: When lint runs with --fix, it shall normalize only instruction aliases fully determined by local authority, without network access or general workspace reconciliation, and shall fail with a conflict without touching the workspace when a target is unowned or its desired content is ambiguous. It shall read the lockfile before any write, refusing a lockfile version this CLI does not read untouched, and shall record the projection rows of what it repaired in the same transaction.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: A repair is a write to a real working tree, so the decisive evidence is the tree itself: the alias that appears, and the authored file that is still byte-identical afterwards.
- Methods: example
- Source: [`packages/core/workspace-features/src/linting/run/fix-repairs-only-determined-state.spec.ts`](../packages/core/workspace-features/src/linting/run/fix-repairs-only-determined-state.spec.ts)

##### Local lint honors configured rule severities

- Requirement: `cli/lint/honors-configured-rule-severities`
- Owner: `workspace-features`
- Statement: For each lint rule, lint shall report findings at the severity axm.json configures, suppress the rule when configured off, and apply the catalog default when unconfigured.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Severity resolution reads the workspace's own settings document and decides the reported finding and summary; no process boundary adjudicates it.
- Methods: decision-table
- Additional evidence: process via [`apps/cli-e2e/src/lint.e2e.test.ts`](../apps/cli-e2e/src/lint.e2e.test.ts) — Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.
- Source: [`packages/core/workspace-features/src/linting/run/honors-configured-rule-severities.spec.ts`](../packages/core/workspace-features/src/linting/run/honors-configured-rule-severities.spec.ts)

##### Local lint does not consult the Registry

- Requirement: `cli/lint/local-inspection-requires-no-registry`
- Owner: `workspace-features`
- Statement: Lint shall inspect local workspace facts without consulting the Registry, including when installed extensions have changed lifecycle metadata.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Supersedes: `cli/lint/reports-deprecated-installed`
- Additional evidence: process via [`apps/cli-e2e/src/local-inspection-without-registry.e2e.test.ts`](../apps/cli-e2e/src/local-inspection-without-registry.e2e.test.ts) — The compiled CLI inspects a real installed local Skill while its configured Registry returns 503 to every request. An independent HTTP journal stays empty for local inspection and observes an explicit remote-read control.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/local-inspection-requires-no-registry.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/local-inspection-requires-no-registry.spec.ts)

##### Lint fails a normal run on errors and a strict run on warnings as well

- Requirement: `cli/lint/normal-and-strict-runs-fail-by-severity`
- Owner: `workspace-features`
- Statement: When lint finishes, a normal run shall fail only when an error finding exists, a --strict run shall fail when an error or warning finding exists, and both runs shall succeed on informational or no findings while reporting the same findings and summary.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The pass/fail verdict is the feature's own typed outcome; mapping it onto a process exit code is the CLI's separate rule.
- Methods: decision-table
- Derived from: `cli/lint/honors-configured-rule-severities`
- Additional evidence: process via [`apps/cli-e2e/src/lint.e2e.test.ts`](../apps/cli-e2e/src/lint.e2e.test.ts) — Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.
- Source: [`packages/core/workspace-features/src/linting/run/normal-and-strict-runs-fail-by-severity.spec.ts`](../packages/core/workspace-features/src/linting/run/normal-and-strict-runs-fail-by-severity.spec.ts)

##### Lint observes only the selected filesystem view

- Requirement: `cli/lint/observes-selected-filesystem-view`
- Owner: `workspace-features`
- Statement: When lint runs without --fix, it shall evaluate only the selected view — the staged content and its index fingerprint for git-index, the live filesystem for filesystem — including which official AXM skill package that view's settings and lock state select, report diagnostic locations against the selected workspace rather than any snapshot of it, and leave the Git index unchanged.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`, `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: Only a real Git index, driven through the git executable, can hold staged content that differs from the working tree, yield the index fingerprint, and show afterwards that the index and status were left untouched; an in-memory run has no Git index to observe.
- Methods: example
- Derived from: `cli/lint/reports-facts-without-mutation`
- Additional evidence: process via [`apps/cli-e2e/src/lint.e2e.test.ts`](../apps/cli-e2e/src/lint.e2e.test.ts) — Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.
- Additional evidence: platform via [`apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts`](../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts) — Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.
- Source: [`packages/core/workspace-features/src/linting/run/observes-selected-filesystem-view.spec.ts`](../packages/core/workspace-features/src/linting/run/observes-selected-filesystem-view.spec.ts)

##### Lint fix preview describes offline normalization without applying it

- Requirement: `cli/lint/preview-is-pure`
- Owner: `workspace-features`
- Statement: When lint runs with --fix --preview, it shall report eligible instruction-alias normalization without changing workspace state or accessing a registry, and applying the same local state shall normalize those aliases without performing general workspace reconciliation.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `cli/lint/fix-repairs-only-determined-state`
- Source: [`packages/core/workspace-features/src/linting/run/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/linting/run/preview-is-pure.spec.ts)

##### Lint reports agent content in a project folder without workspace settings

- Requirement: `cli/lint/reports-agent-content-without-settings`
- Owner: `workspace-features`
- Statement: When a project folder that is not the user home has no project workspace settings, lint shall report one warning per agent instruction file and per non-empty agent output directory under workspace/agent-content-has-settings naming its path, its entry count, and the agents that read it, as facts without commands; a folder with settings, or the user home itself, shall produce no such finding.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Agent content and missing settings are real files in a project folder on disk, decided against a separate user home; production lint observes them without creating settings.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-agent-content-without-settings.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-agent-content-without-settings.spec.ts)

##### Broken native links are counted by physical entry without shadow warnings

- Requirement: `cli/lint/reports-broken-native-output-links`
- Owner: `workspace-features`
- Statement: Lint shall report each dangling native skill or subagent link once with its path and target, exclude it from same-name collisions, and distinguish failed observations from missing targets without modifying links or targets.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lint observes real temporary project and user directories containing dangling links and a loop.
- Methods: example
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-broken-native-output-links.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-broken-native-output-links.spec.ts)

##### Lint distinguishes exposed official guidance from declared compatibility

- Requirement: `cli/lint/reports-exposed-official-skill-freshness`
- Owner: `workspace-features`
- Statement: Lint shall warn once per physical official AXM skill tree with incompatible or missing compatibility metadata actually exposed to configured agents, retaining all discovery paths, readers, known version and ownership evidence. This warning shall neither establish ownership nor change the declared-skill compatibility result. Same-named content from another owner and content not exposed to configured agents shall not trigger it.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lint observes separate project and user trees with multiple native links and preserves their bytes.
- Methods: example
- Derived from: `cli/lint/undeclared-official-skill-is-informational`
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-exposed-official-skill-freshness.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-exposed-official-skill-freshness.spec.ts)

##### Lint preserves workspace files whether the run succeeds or fails

- Requirement: `cli/lint/reports-facts-without-mutation`
- Owner: `workspace-features`
- Statement: When lint runs without --fix, it shall preserve every workspace file, directory, symbolic link, and file's contents whether the run succeeds or fails.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The workspace is a real directory of files, directories and symbolic links, so the whole-tree snapshot before and after is the decisive evidence; nothing about the guarantee needs a separate process.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/lint.e2e.test.ts`](../apps/cli-e2e/src/lint.e2e.test.ts) — Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.
- Source: [`packages/core/workspace-features/src/linting/run/reports-facts-without-mutation.spec.ts`](../packages/core/workspace-features/src/linting/run/reports-facts-without-mutation.spec.ts)

##### Lint reports installed extensions that are not configured

- Requirement: `cli/lint/reports-installed-but-not-configured`
- Owner: `workspace-features`
- Statement: When an extension proven by accepted metadata in the install root is reached by no desired route, lint shall report one warning per such extension under workspace/installed-but-not-configured stating its identity, type, scope, canonical path, source directory, and whether a lock row exists, as facts without commands.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Leftovers are decided from a real install root, lockfile, and settings on disk; production lint observes them without mutating the workspace.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts`](../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts) — Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-installed-but-not-configured.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-installed-but-not-configured.spec.ts)

##### Lint reports a folder without workspace settings instead of refusing to run

- Requirement: `cli/lint/reports-missing-settings-as-finding`
- Owner: `workspace-features`
- Statement: When the selected scope has no workspace settings, lint shall complete and report the missing settings file as an error under workspace/initialized alongside its other findings, and shall not create the settings file.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: A missing settings file is a real absence in a folder on disk; the lint feature over live workspace services decides whether the run completes and what it reports.
- Methods: example
- Derived from: `apps/cli-e2e/src/cli-commands/lint/command.e2e.ts`
- Source: [`packages/core/workspace-features/src/linting/run/reports-missing-settings-as-finding.spec.ts`](../packages/core/workspace-features/src/linting/run/reports-missing-settings-as-finding.spec.ts)

##### Lint reports edited projections and AXM fences it does not manage

- Requirement: `cli/lint/reports-modified-projections-and-unknown-fences`
- Owner: `workspace-features`
- Statement: A workspace lint run shall report, as information, each recorded projection unit whose bytes differ from the output digest AXM last recorded for it, comparing a whole file directly and a region through its body only, naming the path, that AXM replaces it when its inputs change, and where to make the change instead; and shall report, as information, each AXM fence outside the region vocabulary in the canonical instruction file or .gitignore with its path and line, saying it is left untouched. Fences inside Markdown code blocks shall not be reported, and the run shall change no file.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Recorded rows are a real lockfile and the compared bytes are real files under a temporary workspace; production lint reads both without mutating either.
- Methods: example
- Derived from: `workspace/projections/fences-are-name-only-and-top-level`, `workspace/lockfile/records-projection-currency`
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-modified-projections-and-unknown-fences.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-modified-projections-and-unknown-fences.spec.ts)

##### Lint reports project agent outputs that share a name with a user-scope output

- Requirement: `cli/lint/reports-project-outputs-shadowed-by-user-scope`
- Owner: `workspace-features`
- Statement: When a resolvable project agent skill or subagent output shares its name with a resolvable user-scope output that a configured agent reads, lint shall report one warning per pair of physical content trees, retaining every reader/path pair under workspace/project-outputs-not-shadowed naming the type, the name, both paths, and only configured agents that read both, as facts without commands.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: A collision is decided from real agent directories under a project folder and a separate user home on disk; production lint observes both without mutating either.
- Methods: example
- Assumptions: Agents resolve user-scope skill and subagent directories relative to the selected user home.
- Open questions: Which copy an agent loads when names collide is agent-defined and not recorded in the agent capability catalog, so the finding names no winner.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-project-outputs-shadowed-by-user-scope.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-project-outputs-shadowed-by-user-scope.spec.ts)

##### Lint reports authored extensions that are not declared

- Requirement: `cli/lint/reports-undeclared-authored-extensions`
- Owner: `workspace-features`
- Statement: When a project workspace's standard authoring folder for an extension type holds an extension whose valid manifest matches its path identity and settings hold no declaration for it, enabled or disabled, lint shall report one warning under workspace/authored-extension-declared stating its identity, type, authoring path, and manifest version, shall not report that extension under workspace/managed-file-unowned, shall not report a lookalike with a missing, invalid, or mismatched manifest as undeclared, and lint --fix shall not add a declaration.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Authored extensions, their manifests, and settings are real files; production lint and lint --fix observe them and the settings document on disk.
- Methods: example, decision-table
- Derived from: `cli/lint/authored-skills-are-not-agent-output`
- Supersedes: `cli/lint/reports-undeclared-authored-packages`
- Additional evidence: process via [`apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts`](../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts) — Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-undeclared-authored-extensions.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-undeclared-authored-extensions.spec.ts)

##### Lint reports unrecognized install root entries

- Requirement: `cli/lint/reports-unrecognized-install-root-entries`
- Owner: `workspace-features`
- Statement: When the install root holds an entry that is neither an installed extension nor AXM staging, lint shall report one warning per such entry under workspace/install-root-entries-recognized stating its path, scope, and entry kind, and shall not change the entry.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Entry kinds (file, directory, symbolic link) and AXM staging names are observed from a real install root on disk.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts`](../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts) — Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-unrecognized-install-root-entries.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-unrecognized-install-root-entries.spec.ts)

##### Lint reports AXM-owned user-scope agent outputs when user settings are unreadable

- Requirement: `cli/lint/reports-user-outputs-without-settings`
- Owner: `workspace-features`
- Statement: When user-scope agent outputs carry AXM ownership proof and the user workspace has no readable settings, a project lint run shall report one warning per such output under workspace/user-outputs-have-settings naming its type, path, ownership proof, and the expected user settings path, as facts without commands, and shall not report user-scope outputs without ownership proof. A user-scope Subagent file is owned when its name is an accepted user-scope Subagent at the agent's native path; a hand-written Subagent file beside it is not.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Ownership proof is a real symlink to the exact canonical source named by an accepted user-scope resolution and settings readability is a real file under a separate user home; production lint observes both without mutating either.
- Methods: example
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/reports-user-outputs-without-settings.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/reports-user-outputs-without-settings.spec.ts)

##### An explicit lint workspace selects its exact root

- Requirement: `cli/lint/selects-explicit-workspace-root`
- Owner: `workspace-features`
- Statement: Lint shall use an explicit workspace as its exact root, including a nested staged workspace, select the repository root for staged lint only when the workspace is omitted, and reject an explicit workspace with user scope as usage.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: A real repository and Git index distinguish an explicitly selected nested workspace from repository-root discovery.
- Methods: example
- Source: [`packages/core/workspace-features/src/linting/run/selects-explicit-workspace-root.spec.ts`](../packages/core/workspace-features/src/linting/run/selects-explicit-workspace-root.spec.ts)

##### Skill lint reports required native locations independently of membership

- Requirement: `cli/lint/skills-follow-native-location-observations`
- Owner: `workspace-features`
- Statement: When lint evaluates Skill realization, it shall report missing shared-policy locations even without configured agents and missing required primary locations even when an additional read location is populated, shall accept owned physical aliases, and shall distinguish preserved foreign content from owned output that contradicts disabled intent.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lint reads native temporary workspace files and links; filesystem snapshots observe findings, repairs and read-only behavior.
- Methods: decision-table, example
- Derived from: `workspace/skills/physical-locations-include-shared-policy`
- Source: [`packages/core/workspace-features/src/linting/run/skills-follow-native-location-observations.spec.ts`](../packages/core/workspace-features/src/linting/run/skills-follow-native-location-observations.spec.ts)

##### Browser sign-in completion follows saved credentials

- Requirement: `cli/login/browser-completion-follows-credential-persistence`
- Owner: `registry-access`
- Statement: For loopback sign-in, AXM shall report browser completion only after issuer validation, successful code exchange, and credential persistence, reporting callback receipt while finishing and terminal recovery on failure.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The examples observe the streamed response from the real loopback HTTP listener while exchange and credential storage are controlled through their services.
- Methods: example
- Derived from: `packages/supporting/registry-access/src/adapters/loopback-login.ts`
- Limitation: The HTTP evidence does not establish visual rendering or a real identity-provider round trip. Retires when: Record browser verification of the provider, callback, and terminal result.
- Source: [`packages/supporting/registry-access/src/authentication/browser-completion-follows-credential-persistence.spec.ts`](../packages/supporting/registry-access/src/authentication/browser-completion-follows-credential-persistence.spec.ts)

##### Device sign-in leaves the clipboard alone unless asked

- Requirement: `cli/login/device-sign-in-copies-only-on-request`
- Owner: `registry-access`
- Statement: Device sign-in shall not write to the clipboard unless the person asks for a copy while the sign-in waits.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Assumptions: The copy a person asks for runs through the application's wait, which this capability does not drive; the examples observe that the sign-in itself never copies.
- Source: [`packages/supporting/registry-access/src/authentication/device-sign-in-copies-only-on-request.spec.ts`](../packages/supporting/registry-access/src/authentication/device-sign-in-copies-only-on-request.spec.ts)

##### Signing in again picks up a sign-in that is still pending

- Requirement: `cli/login/resumes-pending-sign-in-when-no-flow-is-named`
- Owner: `registry-access`
- Statement: When sign-in names no flow and an unexpired device authorization is pending for the selected Registry, AXM shall wait on that authorization instead of starting a new sign-in, without saying it fell back to device-code sign-in.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/login.ts`, `packages/supporting/registry-access/src/authentication/device-login.ts`
- Assumptions: A display is set, so without a pending authorization the same environment would choose browser sign-in.
- Source: [`packages/supporting/registry-access/src/authentication/resumes-pending-sign-in-when-no-flow-is-named.spec.ts`](../packages/supporting/registry-access/src/authentication/resumes-pending-sign-in-when-no-flow-is-named.spec.ts)

##### A ledger preserves full names at every width

- Requirement: `cli/names-yield-width-last`
- Owner: `cli`
- Statement: A ledger shall preserve the complete identity of each extension, including its publisher, and move the other fields below the name when the row cannot fit.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Boundary rationale: Layout is a pure function of a document and a terminal width, so the whole obligation is decided in memory.
- Methods: example
- Derived from: `cli/ledger-width-relocates-values`
- Source: [`apps/cli/src/screen/names-yield-width-last.spec.ts`](../apps/cli/src/screen/names-yield-width-last.spec.ts)

##### A result that did not succeed names a recovery that fits it

- Requirement: `cli/non-success-results-name-a-fitting-recovery`
- Owner: `cli`
- Statement: When an operation settles partial, failed, blocked, or interrupted, its `Next` shall name at least one recovery that fits the outcome — the emitting command narrowed to the units that did not settle where an unchanged retry can help, or a recovery the producer of a failure stated, for every unit that failed — and shall not consist solely of a generic inventory suggestion; where no command can change the outcome, it shall offer no retry; and in a user-scope workspace each classified recovery invocation shall appear once, addressed with `--scope user` exactly when its route accepts that flag. Whether a retry can help is the kernel's one decision per failure: the producer's stated retryability, or else its category.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Boundary rationale: The recovery is derived from the settled resolution and the adapter's own route spelling, both in memory. Which blocker a command's own refusal admits is the emitting feature's and is not decided here.
- Methods: example, decision-table
- Derived from: `cli/unsettled-units-state-their-reason`, `cli/recovery-commands-preserve-classified-arguments`
- Limitation: Examples drive the shared operation document and the retry policy. That each adapter spells its own route correctly is witnessed by that adapter's tests. Retires when: Bind adapter evidence here when a route's spelling becomes an accepted obligation of its own.
- Source: [`apps/cli/src/non-success-results-name-a-fitting-recovery.spec.ts`](../apps/cli/src/non-success-results-name-a-fitting-recovery.spec.ts)

##### Pack projection refusals retain the instruction recovery

- Requirement: `cli/packs/reports-instruction-recovery`
- Owner: `workspace-features`
- Statement: When Pack installation or update is refused because a required instruction route is not current, AXM shall expose the affected path and the producer's explanation in the ordinary refusal and offer a sync recovery addressed to the selected workspace scope.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Pack planning and failure rendering inspect a missing native alias in a temporary workspace; executing sync and retrying establish that the recovery repairs the refused precondition.
- Methods: example
- Derived from: `cli/non-success-results-name-a-fitting-recovery`
- Additional evidence: process via [`apps/cli-e2e/src/pack-instruction-recovery.e2e.test.ts`](../apps/cli-e2e/src/pack-instruction-recovery.e2e.test.ts) — The built CLI must show the producer's path and recovery in both ordinary and machine output; replaying that command must repair the selected user scope and make the refused Pack operation succeed.
- Source: [`packages/core/workspace-features/src/lifecycle/update/reports-instruction-recovery.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/reports-instruction-recovery.spec.ts)

##### A read carries the credential the invocation holds

- Requirement: `cli/reads-carry-the-invocations-credential`
- Owner: `registry-access`
- Statement: When an invocation reads from a Registry, AXM shall present the credential it holds — so a signed-in person sees what their permissions allow, including their own private extensions — shall read anonymously when it holds none rather than refusing, shall fail the read with the reason, sending nothing, when a credential source it was pointed at — configuration, a token file, or the credential store — cannot be read or decoded, shall treat a read the Registry rejects for its credential exactly as a rejected write — renewing a stored session once and retrying, and otherwise keeping the rejection rather than reading anonymously — and shall leave a credential the caller set on the request exactly as the caller set it.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The live credential adapter reads real isolated files so malformed and unreadable persisted credentials cannot become anonymous requests.
- Methods: example
- Derived from: `packages/supporting/registry-access/src/adapters/request-authorization.ts`
- Additional evidence: process via [`apps/cli-e2e/src/rejected-read-credential.e2e.test.ts`](../apps/cli-e2e/src/rejected-read-credential.e2e.test.ts) — A real invocation and HTTP journal show that an unreadable credential stops discovery before dispatch and a rejected read follows the same renewal as a rejected write.
- Source: [`packages/supporting/registry-access/src/adapters/reads-carry-the-invocations-credential.spec.ts`](../packages/supporting/registry-access/src/adapters/reads-carry-the-invocations-credential.spec.ts)

##### An automatic registry retry tells people what will happen next

- Requirement: `cli/registry-retry-reports-the-scheduled-attempt`
- Owner: `cli`
- Statement: For each scheduled registry retry, AXM shall give people one notice naming the task, delay, next attempt and attempt limit, omit it in quiet mode, reserve raw request diagnostics for human debug output and preserve the corresponding machine wait and wait-end events when progress is enabled.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: memory; selection: per-change
- Boundary rationale: The production operation observer and logger write to in-memory streams from a supplied retry decision. The registry request policy owns scheduling and the in-flight attempt is a separate observation.
- Methods: example
- Derived from: `cli/retried-work-names-the-attempt-in-flight`, `packages/supporting/registry-client/src/request-policy.test.ts`
- Source: [`apps/cli/src/registry-retry-reports-the-scheduled-attempt.spec.ts`](../apps/cli/src/registry-retry-reports-the-scheduled-attempt.spec.ts)

##### A captured result remains useful without the interactive transcript

- Requirement: `cli/results-stand-alone-on-stdout`
- Owner: `cli`
- Statement: When AXM produces a primary human result, stdout shall contain that result's selected facts, findings, disposition and recovery without depending on activity or diagnostic context on stderr, including previews and unsuccessful assessments.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/non-success-results-name-a-fitting-recovery`
- Source: [`apps/cli/src/screen/results-stand-alone-on-stdout.spec.ts`](../apps/cli/src/screen/results-stand-alone-on-stdout.spec.ts)

##### The transport renews a stored session, and nothing else does

- Requirement: `cli/session/renews-the-stored-session-once`
- Owner: `registry-access`
- Statement: When an invocation presents a stored session, AXM shall renew it before a request whose access token expires within five minutes and once after the Registry rejects it, present the renewed credential on a single retry, report being signed out when the Registry refuses the renewal, keep the session and fail the request with the reason when the Registry cannot be reached or credential storage refuses, never reporting either as being signed out, and never renew an ambient credential.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/adapters/request-authorization.ts`, `packages/supporting/registry-access/src/credentials/session-refresh.ts`
- Supersedes: `cli/whoami/refreshes-rejected-stored-credentials`
- Source: [`packages/supporting/registry-access/src/adapters/renews-the-stored-session-once.spec.ts`](../packages/supporting/registry-access/src/adapters/renews-the-stored-session-once.spec.ts)

##### Initialization discloses relevant native leftovers before approval and preserves user links

- Requirement: `cli/setup/reports-native-output-concerns`
- Owner: `workspace-features`
- Statement: Initialization shall report broken native links and same-name user collisions relevant to its proposed outputs before approval using lint's classifications, re-observe on apply, and preserve unowned links and their targets.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production setup observes real temporary project and user directories before and after preview and apply; the bundled skill install remains the application's separate boundary.
- Methods: example
- Derived from: `cli/lint/reports-broken-native-output-links`
- Source: [`packages/core/workspace-features/src/configuration/setup/reports-native-output-concerns.spec.ts`](../packages/core/workspace-features/src/configuration/setup/reports-native-output-concerns.spec.ts)

##### Sync distinguishes malformed selectors from absent extensions

- Requirement: `cli/sync/invalid-selectors-name-the-fqn-shape`
- Owner: `workspace-features`
- Statement: Sync shall reject a malformed target with a validation diagnostic naming @owner/type/name and suggesting axm list, without changing workspace state. A valid fully qualified name absent from desired state shall remain not_found.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Source: [`packages/core/workspace-features/src/sync/invalid-selectors-name-the-fqn-shape.spec.ts`](../packages/core/workspace-features/src/sync/invalid-selectors-name-the-fqn-shape.spec.ts)

##### Sync re-accepts the desired state of a workspace without a lockfile

- Requirement: `cli/sync/reaccepts-desired-state-without-a-lockfile`
- Owner: `workspace-features`
- Statement: When a workspace's lockfile is absent, previewing and then applying sync, after any unproven acquired content is preserved outside its authoritative path, shall re-accept the desired state into a lockfile at the supported version, selecting each re-accepted extension within its effective desired constraint so that a direct pin on a Pack member holds; when no version satisfies a Pack member's direct pin and every requiring Pack range, the preview and the apply shall each block that member and every Pack requiring it, naming every contributor, and the apply shall accept no resolution for them while independent extensions still converge; and a workspace holding only workspace-authored content shall finish without a lockfile.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/lockfile-rejections-name-recovery-routes`, `workspace/desired-state/effective-constraint-has-one-owner`
- Supersedes: `cli/lockfile-rejections-name-recovery-routes`
- Source: [`packages/core/workspace-features/src/sync/reaccepts-desired-state-without-a-lockfile.spec.ts`](../packages/core/workspace-features/src/sync/reaccepts-desired-state-without-a-lockfile.spec.ts)

##### A read-only table keeps each row on one line before it keeps an extra column

- Requirement: `cli/tables-keep-rows-scannable`
- Owner: `cli`
- Statement: When a read-only table does not fit the available width, it shall give up its optional columns before it wraps any cell, shall stack fields under the full name when required columns no longer fit, shall set its rows apart with a blank line whenever any row spans more than one line, and shall name the columns it hid on a line set apart from its rows that says how to see them with --verbose. Columns without values shall be omitted. Verbose output shall show every populated column at the same width.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Boundary rationale: Table layout is a pure function of a document and a terminal width, so the whole obligation is decided in memory.
- Methods: example
- Derived from: `cli/names-yield-width-last`, `cli/ascii-human-output-preserves-content`
- Assumptions: A name column's cells are identifiers a reader scans down, so a name split across lines reads as two rows.
- Source: [`apps/cli/src/screen/tables-keep-rows-scannable.spec.ts`](../apps/cli/src/screen/tables-keep-rows-scannable.spec.ts)

##### A refused workload token points at the trusted publisher's permissions

- Requirement: `cli/trusted-publishing/refusals-name-the-trusted-publishers-permissions`
- Owner: `cli`
- Statement: When the invocation's credential for its default Registry comes from a GitHub Actions identity and the Registry forbids an operation for the credential's scope or resource limits or for a publish rule other than an exhausted quota or plan limit, AXM shall recover by pointing at the trusted publisher's permissions on the selected Registry's web surface rather than at a signed-in session, on the command and plan-step paths alike, and shall leave every other refusal and every other credential's refusal as the Registry's own recovery reads.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Derived from: `apps/cli/help/topics/environment.md`
- Source: [`apps/cli/src/app-error/trusted-publisher-refusals-name-its-permissions.spec.ts`](../apps/cli/src/app-error/trusted-publisher-refusals-name-its-permissions.spec.ts)

##### A unit that did not settle as planned says why, and what it was left in

- Requirement: `cli/unsettled-units-state-their-reason`
- Owner: `cli`
- Statement: At every supported width, including unbounded streams, and at quiet, normal and verbose detail, human output shall name each unsettled unit beside its full reason or an explicit statement that no reason was supplied, omit the machine category code, describe shared reasons and dispositions once where applicable, distinguish retained, restored, unverified and incomplete work, identify sync sources, versions and downgrade risk separately from extension names, and identify unattempted work by name with its reason except where another reason already explains the stop at quiet or normal detail, when AXM may group that work while naming small interrupted groups.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Boundary rationale: The reason is the sentence a producer settled its unit with, carried on the resolution. Which units fail, and why, belongs to those producers and is not decided here.
- Methods: example, property
- Derived from: `cli/mutations-are-closure-atomic`
- Limitation: Examples and the property drive the settled operation document. That a producer settles a failed unit with a reason at all is witnessed by the producers' own tests, not decided here. Retires when: Bind producer evidence here if a producer is ever allowed to settle a unit unsettled without a stated reason.
- Source: [`apps/cli/src/unsettled-units-state-their-reason.spec.ts`](../apps/cli/src/unsettled-units-state-their-reason.spec.ts)

##### Availability outcomes retain the observed reason

- Requirement: `cli/upgrade/availability-failures-are-attributed`
- Owner: `cli`
- Statement: When installer preparation or availability blocks an upgrade, human and machine results shall agree with the recorded observation, distinguish affirmative absence from indeterminate failure and formula version mismatch, and report mutation and verification as not attempted.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/upgrade/machine-result-is-upgrade-assessment`
- Source: [`apps/cli/src/root/upgrade/availability-failures-are-attributed.spec.ts`](../apps/cli/src/root/upgrade/availability-failures-are-attributed.spec.ts)

##### Usage failures show a synopsis followed by one error block

- Requirement: `cli/usage-errors-render-once`
- Owner: `cli-e2e`
- Statement: A parser usage failure shall exit 2 with a command synopsis, full help invocation and one Usage error block in human output or one structured failure document with code usage in machine output.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: Duplicate rendering is observable across the built process stdout and stderr boundaries.
- Methods: example
- Derived from: `cli/command-help-is-complete`
- Source: [`apps/cli-e2e/src/usage-errors-render-once.spec.ts`](../apps/cli-e2e/src/usage-errors-render-once.spec.ts)

##### Identity inspection shows the active identity and permissions

- Requirement: `cli/whoami/reports-safe-effective-identity`
- Owner: `cli`
- Statement: When signed in, whoami shall report the handle, Registry, credential type, credential authority, the approving sign-in time when there is one, the name of the trusted publisher behind a workload token when there is one, and source-backed or unavailable expiry from the canonical Registry identity operation in labeled human fields and machine output; it shall report the permission level, its owner and extension allowlist, and enforced extension restrictions only for a limited credential, in the vocabulary a token is described in, and shall exclude email, credential identifiers, token material, and the Registry's internal scope strings and permission markers.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Source: [`apps/cli/src/root/auth/reports-safe-effective-identity.spec.ts`](../apps/cli/src/root/auth/reports-safe-effective-identity.spec.ts)

##### Minimum release-age decisions state their outcome and recovery

- Requirement: `cli/withheld-releases-name-recovery-from-the-emitting-command`
- Owner: `cli`
- Statement: When a command holds, refuses, or explicitly allows an otherwise-too-young release under the minimum release age, its diagnostic shall state that observable outcome before the policy mechanism, preserve the release and timing evidence, name recovery routes reachable from the emitting command when action is required, and avoid naming any command the operator did not run. Machine and detailed output shall retain each exception evaluation. Ordinary output shall announce only a proposed new release in preview or a newly accepted release after a surviving commit, including releases supplied through Packs. It shall mark the affected plan or result rows and summarize distinct releases together only when the outcome, exception, scope, age window and displayed UTC eligibility minute agree. It shall identify the releases explicitly when the markers alone cannot identify them, including before confirmation. A one-time override shall name --ignore-release-age. Routine holdbacks shall be informational.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: example
- Source: [`apps/cli/src/withheld-releases-name-recovery-from-the-emitting-command.spec.ts`](../apps/cli/src/withheld-releases-name-recovery-from-the-emitting-command.spec.ts)

##### Web completion links follow the Registry that refused

- Requirement: `registry-client/web-completion-links-follow-the-refusing-registry`
- Owner: `registry-client`
- Statement: When a Registry refuses an operation that only a browser session may perform, AXM shall link the web surface paired with that Registry, and shall link AgentXM support for a suspended identity whichever Registry refused.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Recorded Registry refusals pass through the public failure translation; the suggested links are its whole observable result.
- Methods: example, decision-table
- Derived from: `cli/authentication/settings-links-follow-the-selected-registry`
- Source: [`packages/supporting/registry-client/src/web-completion-links-follow-the-refusing-registry.spec.ts`](../packages/supporting/registry-client/src/web-completion-links-follow-the-refusing-registry.spec.ts)

##### A desired extension's missing accepted resolution is one reported fact

- Requirement: `workspace/observation/one-fact-per-desired-node`
- Owner: `workspace-features`
- Statement: When a desired extension, enabled or disabled, has no accepted resolution, AXM shall judge that fact once for the extension, lint shall report it as exactly one finding, a sync that cannot restore it shall report it as exactly one blocker stating the same fact, and once sync realizes the extension lint shall report nothing for it.
- Class: functional
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The fact is judged from a real settings file, lockfile, installed Pack, and file Registry on disk, and lint and sync read that one workspace through the production layers.
- Methods: example
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/one-fact-per-desired-node.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/one-fact-per-desired-node.spec.ts)

#### Quality

##### Error reports keep credentials out of diagnostic details

- Requirement: `cli/errors-do-not-disclose-credentials`
- Owner: `cli`
- Statement: AXM shall redact credential values, including an exact credential the Registry echoed under a sensitive key and an AgentXM session, refresh, personal access, or workload token wherever it appears, from error reports and their diagnostic details in human and machine output at every supported verbosity level, from the plan result document, from the publish result's cause including a Git reason it reports, and from the failure detail a resolved unit publishes on the lifecycle event stream; and a refused Registry location or redirect shall be reported without the credentials, query, or fragment it carried.
- Class: quality (security)
- Role: experience
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/machine-output.md`, `apps/cli/src/cli-runtime/handle-error.test.ts`, `apps/cli/src/cli-runtime/json-envelope.test.ts`
- Limitation: The lifecycle-event example drives the projector and the redaction the producer applies. That every producer applies it before publishing is witnessed by `cli/long-running-operations-emit-lifecycle-events`. Retires when: Bind producer evidence here if a producer ever publishes a failure detail the shared redaction has not seen.
- Limitation: These examples exercise production error construction and channel rendering with supplied verbosity settings; they do not establish every command-specific diagnostic producer or global flag combination. Retires when: Bind process evidence for global verbosity selection and review diagnostic producers for values that bypass the shared error boundary.
- Additional evidence: process via [`apps/cli-e2e/src/command.e2e.test.ts`](../apps/cli-e2e/src/command.e2e.test.ts) — Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.
- Additional evidence: process via [`apps/cli-e2e/src/smoke.e2e.test.ts`](../apps/cli-e2e/src/smoke.e2e.test.ts) — Observes the shipped process streams under --json: exactly one stdout document per invocation, NDJSON diagnostics on stderr, and the redacted error envelope for failing and defect invocations — channel separation the in-memory renderer capture cannot prove.
- Source: [`apps/cli/src/app-error/errors-do-not-disclose-credentials.spec.ts`](../apps/cli/src/app-error/errors-do-not-disclose-credentials.spec.ts)

##### Local trace receipts identify the exact invocation

- Requirement: `cli/local-tracing-identifies-invocations`
- Owner: `cli`
- Statement: Explicitly requested local trace receipts shall identify the invocation's exported trace and validated build provenance, distinguish traced execution from runtime startup and export finalization, and preserve command output, outcome, existing files, and private inputs.
- Class: quality (reliability)
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Concurrent invocations write actual receipt files and export to a loopback OTLP receiver.
- Methods: example
- Additional evidence: binary via [`apps/cli-e2e/src/binary-local-tracing.e2e.test.ts`](../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts) — Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.
- Source: [`apps/cli/src/cli-runtime/local-tracing-identifies-invocations.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-identifies-invocations.spec.ts)

##### Default summaries preserve work accounting as item counts grow

- Requirement: `cli/local-tracing-summarizes-work`
- Owner: `cli`
- Statement: Local tracing shall aggregate completed work by stable operation ownership and bounded semantic dimensions, preserving exact counts, known measured totals and measurement coverage in summary and explicitly selected detail modes without constructing per-occurrence summary spans or allocating a summary group for every repeated item.
- Class: quality (performance)
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The real exporter sends observed filesystem-port calls to a loopback OTLP receiver; independent adapter records own the expected calls and bytes.
- Methods: example
- Source: [`apps/cli/src/cli-runtime/local-tracing-summarizes-work.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-summarizes-work.spec.ts)

#### Constraints

##### Git-index lint requires a resolved project index

- Requirement: `cli/lint/git-index-requires-a-resolved-index`
- Owner: `workspace-features`
- Statement: When lint selects the Git index outside a Git repository, while its index contains unresolved merge entries, with --scope user, or together with --fix, AXM shall refuse the request explaining why that view cannot be evaluated, without changing the index or the working tree.
- Class: constraint
- Role: experience
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: Only a real Git repository driven through the git executable can hold an unmerged index stage, so the refusals and the untouched index and working tree are established against real repositories; the built CLI adjudicates nothing this rule decides.
- Methods: decision-table, example
- Derived from: `cli/lint/observes-selected-filesystem-view`, `packages/core/workspace-features/src/linting/run/staged-workspace.test.ts`, `apps/cli/help/topics/git-hooks.md`
- Source: [`packages/core/workspace-features/src/linting/run/git-index-requires-a-resolved-index.spec.ts`](../packages/core/workspace-features/src/linting/run/git-index-requires-a-resolved-index.spec.ts)

#### Human factors

##### Activity describes observed work without inventing progress

- Requirement: `cli/activity-reports-observed-work`
- Owner: `cli`
- Statement: AXM shall describe observed work, waits, retries and exceptions promptly, show actual Registry, Git and HTTP work during update, install and sync resolution and acquisition with throttled file counts when known, name a sole active child or count concurrent tasks, count only coherent groups without implying durable changes, and limit timed activity to slow work on eligible human terminals with bounded static samples or one transient line starting at 500 ms and redrawn at most eight times per second, at most one elapsed reminder per unmeasured task, comparisons only within an uninterrupted measurement and attempt, priority for questions and waits, and completed delivery before the result.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/long-running-operations-emit-lifecycle-events`, `cli/retried-work-names-the-attempt-in-flight`
- Source: [`apps/cli/src/screen/activity-reports-observed-work.spec.ts`](../apps/cli/src/screen/activity-reports-observed-work.spec.ts)

##### ASCII output changes display symbols while preserving content

- Requirement: `cli/ascii-human-output-preserves-content`
- Owner: `cli`
- Statement: In human output, AXM shall use seven-bit ASCII display symbols without transliterating content when AXM_ASCII is 1 or true, TERM is dumb, or the declared locale inputs consistently name non-UTF-8 locales, and shall otherwise use Unicode display symbols when locale inputs are absent or consistently name UTF-8 locales.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/environment.md`, `apps/cli/src/screen/output-policy.test.ts`, `apps/cli/src/screen/paint-text.test.ts`
- Open questions: Which locale input controls glyph selection when LC_ALL, LC_CTYPE, and LANG disagree? Earlier environment prose described a non-UTF-8 input selecting ASCII, while the resolver and an internal example select Unicode if any input names UTF-8; this requirement does not decide mixed-locale precedence.
- Limitation: Examples drive production policy, Output, and painter over recording streams with supplied terminal facts. They cover status, change, progress, separator, truncation, content, and absent-value examples, not an actual terminal font, locale installation, or every authored document. Retires when: Add platform, progress, prompt, or new document evidence when its distinct display-symbol obligation is allocated.
- Source: [`apps/cli/src/screen/ascii-human-output-preserves-content.spec.ts`](../apps/cli/src/screen/ascii-human-output-preserves-content.spec.ts)

##### Human results keep related lines together and separate independent groups

- Requirement: `cli/human-result-spacing`
- Owner: `cli`
- Statement: AXM shall put supporting facts directly below a result headline, keep headings and diagnostics with their details, and separate independent result blocks, diagnostics and next actions with one blank line even when a preview arrives in stages.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Recorded stdout preserves line boundaries across writes from the CLI formatter.
- Methods: example
- Derived from: `cli/results-stand-alone-on-stdout`
- Source: [`apps/cli/src/screen/human-result-spacing.spec.ts`](../apps/cli/src/screen/human-result-spacing.spec.ts)

##### Interactions retain their context and outcome

- Requirement: `cli/interactions-retain-context-and-disposition`
- Owner: `cli`
- Statement: AXM shall preserve review and required-action context, including proposed admissions under release-age exceptions, before interaction controls, append each accepted answer or cancellation and each wait's truthful disposition, and keep input and foreground ownership exclusive while other observed work advances or settles. When a multi-select is cancelled, AXM shall replace its controls, hints and validation messages with one muted line naming the question and stating that it was cancelled. In a migration review AXM shall mark the focused action with a pointer and a color accent when enabled, and show its full extension name whenever space permits alongside the heading, detail and keys. In normal interactive installs, AXM shall separate discovery, selection, review and outcome with one blank line between groups, keep keyboard hints beside their prompt, and align destination paths beneath the install summary.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/output-preserves-committed-history`
- Source: [`apps/cli/src/screen/interactions-retain-context-and-disposition.spec.ts`](../apps/cli/src/screen/interactions-retain-context-and-disposition.spec.ts)

##### Friendly terminal milestones reflect the actual outcome

- Requirement: `cli/milestones-reflect-outcomes`
- Owner: `cli`
- Statement: With emoji enabled, AXM shall greet a person starting interactive workspace setup and reserve celebratory marks for confirmed new workspaces and newly published releases, withholding them from quiet output, previews, warnings and incomplete outcomes.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The rendered human views decide how to present the supplied setup, publication and operation outcomes.
- Methods: example
- Derived from: `cli/operation-review-reports-proposals`, `cli/quiet-keeps-actionable-results`
- Source: [`apps/cli/src/milestones-reflect-outcomes.spec.ts`](../apps/cli/src/milestones-reflect-outcomes.spec.ts)

##### CLI output preserves the story already told

- Requirement: `cli/output-preserves-committed-history`
- Owner: `cli`
- Statement: AXM human output shall preserve committed context, phase dispositions, decisions and exceptions in emission order through later activity, interaction, resize and settlement, replace only active controls or activity during animation, append each observed failure reason or identify an earlier unit with the same reported failure, and defer reasonless failures and reasonless acquisition stops to the final result at normal detail.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`, `extension-adoption`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/unsettled-units-state-their-reason`
- Supersedes: `cli/live-progress-retains-settled-units`
- Assumptions: The terminal retains enough scrollback for the invocation.
- Limitation: Headless terminal replay interprets emitted control bytes but cannot establish every terminal's resize/reflow behavior. Retires when: Representative real-terminal and PTY resize observations supplement emulator evidence.
- Source: [`apps/cli/src/screen/output-preserves-committed-history.spec.ts`](../apps/cli/src/screen/output-preserves-committed-history.spec.ts)

##### Quiet output keeps the facts needed to act

- Requirement: `cli/quiet-keeps-actionable-results`
- Owner: `cli`
- Statement: Quiet human output shall suppress routine activity and successful item detail while retaining requested values, required instructions, a concise disposition, and the identities, available reasons, safe correlation facts and recovery needed to act on unsuccessful or unconfirmed work.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/diagnostic-controls-select-the-requested-detail`, `cli/unsettled-units-state-their-reason`
- Source: [`apps/cli/src/screen/quiet-keeps-actionable-results.spec.ts`](../apps/cli/src/screen/quiet-keeps-actionable-results.spec.ts)

##### Explanations stay readable on wide terminals

- Requirement: `cli/terminal-prose-width`
- Owner: `cli`
- Statement: AXM shall wrap human result prose within the smaller of the terminal width and 96 display cells, preserving copyable values whole and leaving redirected output at natural width.
- Class: human-factors
- Role: experience
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The formatted lines expose the display width and content at each destination.
- Methods: example
- Derived from: `cli/non-tty-output-is-plain-and-unpadded`
- Source: [`apps/cli/src/screen/terminal-prose-width.spec.ts`](../apps/cli/src/screen/terminal-prose-width.spec.ts)

### Goal: agent-interoperability

Configured extensions realize correctly and completely for every configured coding agent's native surfaces.

#### Functional

##### Native configuration readers remain distinct from AXM writer support

- Requirement: `agents/catalog/native-config-readers-are-independent`
- Owner: `extension-model`
- Statement: AXM shall expose documented native configuration locations independently of writer support, declare scope, root, file shape, conditions, and evidence for each location, represent unknown locations without inventing paths, and require writer selections to reference canonical native declarations and native entry dialects without duplicating those contracts.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/core/extension-model/src/unstable/agent-capabilities/native-config-readers.spec.ts`](../packages/core/extension-model/src/unstable/agent-capabilities/native-config-readers.spec.ts)

##### Adding a coding agent records it durably and realizes installed extensions for it

- Requirement: `cli/agents/add/records-membership-and-realizes-outputs`
- Owner: `cli`
- Statement: When a coding agent is added to the workspace, AXM shall record it in the configured agent set and realize installed extensions on its supported native and shared surfaces as permitted by workspace activation and instruction settings in one operation. If an enabled Hook has no supported native implementation for a proposed target, AXM shall refuse the membership change without modifying configured membership or installed outputs.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Recording membership belongs to the configuration feature and realizing installed extensions to the reconciliation feature, so the application layer that composes both is the lowest layer at which one operation does both; the workspace it writes is a real directory.
- Methods: example
- Derived from: `cli/agents/membership-changes-realize-affected-outputs`
- Supersedes: `cli/agents/membership-changes-realize-affected-outputs`
- Additional evidence: process via [`apps/cli-e2e/src/agent-membership.e2e.test.ts`](../apps/cli-e2e/src/agent-membership.e2e.test.ts) — Runs the built CLI end to end so agent membership preview, apply, and removal prove exit codes, JSON envelopes on stdout, per-agent artifacts on disk, and preserved user-authored native files that in-memory execution cannot observe.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts`](../apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts) — Native agent detection, filtered answers and membership configuration are observed in the disposable selected workspace.
- Source: [`apps/cli/src/root/agents/records-membership-and-realizes-outputs.spec.ts`](../apps/cli/src/root/agents/records-membership-and-realizes-outputs.spec.ts)

##### Agent capabilities distinguish native support from AXM integration

- Requirement: `cli/agents/capabilities/describes-native-support-and-axm-integration`
- Owner: `cli`
- Statement: When a person inspects a coding agent’s capabilities, AXM shall report native availability separately from AXM integration and qualified installability, distinguish scoped source review from attributable execution verification, expose missing evidence and its age against the quarterly review budget for every capability, preserve declared native locations and conditions, and report the agent’s lifecycle rather than treating a retired agent as unknown. Permission guidance shall name the applicable surface and the destination for the selected scope.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The report is assembled from the shipped capability catalog and emitted through the machine Output; it reads no workspace, so the handler over a captured Output is the whole subject.
- Methods: example
- Derived from: `apps/cli/src/root/agents/capabilities.test.ts`, `apps/cli/src/root/agents/capabilities.ts`
- Assumptions: Claude Code models native Skill support that AXM integrates with, and a Hook surface AXM writes for it; Pi models natively-supported, plugin-only, and unresolved surfaces in one agent.
- Limitation: These cases inspect AXM's catalog report; they do not establish that the named vendors or plugins currently realize the modeled behavior. Retires when: Verify vendor interoperability through separately identified vendor/runtime evidence when making that claim.
- Limitation: The current catalog provides no planned or unknown AXM-support row for this handler to report; those distinctions retain producer-only fixture evidence. Retires when: Exercise a real catalog row or an explicitly controlled production catalog input for each missing report distinction.
- Source: [`apps/cli/src/root/agents/capabilities/describes-native-support-and-axm-integration.spec.ts`](../apps/cli/src/root/agents/capabilities/describes-native-support-and-axm-integration.spec.ts)

##### Agent inventory distinguishes configured agents, detection and instruction status

- Requirement: `cli/agents/list/reports-instruction-status`
- Owner: `cli`
- Statement: The human agent inventory shall distinguish configuration from detection, label the state of instruction files as instructions, and direct an empty selection to the supported agent catalog.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The command reads configuration and detects agents in an isolated workspace with a controlled executable resolver.
- Methods: example
- Derived from: `cli/agents/list/reports-configured-detected-and-available-agents`
- Source: [`apps/cli/src/root/agents/reports-instruction-status.spec.ts`](../apps/cli/src/root/agents/reports-instruction-status.spec.ts)

##### Removing a coding agent retires it together with the outputs only it reached

- Requirement: `cli/agents/remove/removes-membership-and-owned-outputs`
- Owner: `cli`
- Statement: When a coding agent is removed from the workspace, AXM shall remove it from the durable agent set and remove the owned file outputs no remaining configured agent reaches — a whole file only while its bytes are AXM's last write, or with --discard-modified when AXM recorded writing it, otherwise retaining and reporting it and withdrawing its projection row — retain native MCP and Hook registrations because membership removal grants no native cleanup authority in one operation, shall leave every remaining agent's realization untouched, and shall report retained physical units with the remaining readers or shared policy that requires them. AXM shall refuse and restore the membership change when readback finds an owned output that should have been retired still present or a retained required unit that no longer matches desired content.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Retiring membership belongs to the configuration feature and cleaning up the departing agent's outputs to the reconciliation feature, so the application layer that composes both is the lowest layer at which one operation does both; the outputs it removes are entries in a real directory.
- Methods: example
- Derived from: `cli/agents/membership-changes-realize-affected-outputs`
- Supersedes: `cli/agents/membership-changes-realize-affected-outputs`
- Assumptions: Claude Code declares its own project skills directory while Amp declares the shared `.agents/skills` directory, so one workspace can hold both a single-claimant and a shared agent surface.
- Additional evidence: process via [`apps/cli-e2e/src/agent-membership.e2e.test.ts`](../apps/cli-e2e/src/agent-membership.e2e.test.ts) — Runs the built CLI end to end so agent membership preview, apply, and removal prove exit codes, JSON envelopes on stdout, per-agent artifacts on disk, and preserved user-authored native files that in-memory execution cannot observe.
- Additional evidence: binary via [`apps/cli-e2e/src/binary-smoke.e2e.test.ts`](../apps/cli-e2e/src/binary-smoke.e2e.test.ts) — Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts`](../apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts) — Native agent detection, filtered answers and membership configuration are observed in the disposable selected workspace.
- Source: [`apps/cli/src/root/agents/removes-membership-and-owned-outputs.spec.ts`](../apps/cli/src/root/agents/removes-membership-and-owned-outputs.spec.ts)

##### Hook activation requires native semantics without instruction fallback

- Requirement: `cli/hooks/activation/requires-native-implementation`
- Owner: `workspace-features`
- Statement: When enabling a Hook, AXM shall require a supported native implementation for every configured target and shall block unavailable implementations without rewriting instructions or creating advisory fallback regions. A supported activation shall use native settings and leave instruction content unchanged.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Activation over real workspace files observes the only allowed Hook activation mechanism.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/activation/hooks-require-native-implementation.spec.ts`](../packages/core/workspace-features/src/lifecycle/activation/hooks-require-native-implementation.spec.ts)

##### Install realizes the extension for every configured agent

- Requirement: `cli/install/realizes-for-every-configured-agent`
- Owner: `workspace-features`
- Statement: When an acquirable extension is installed, AXM shall realize it on every native surface supported for that extension type by the configured agents and on its declared shared surfaces, shall report those physical units before first acquisition without claiming current ownership, and shall report the realized units after apply, as permitted by the workspace's activation and instruction settings; a differing instruction alias AXM has no record of writing shall block the install unless the request carries --replace-unrecorded.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Supersedes: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Assumptions: Claude Code and Cursor declare distinct native project skill directories, so two agent locations observe two configured agents beside the shared Skill policy location.
- Additional evidence: process via [`apps/cli-e2e/src/root-install.e2e.test.ts`](../apps/cli-e2e/src/root-install.e2e.test.ts) — Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.
- Source: [`packages/core/workspace-features/src/lifecycle/install/realizes-for-every-configured-agent.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/realizes-for-every-configured-agent.spec.ts)

##### MCP connections reach every configured agent that can represent them

- Requirement: `cli/mcps/projects-to-every-configured-agent`
- Owner: `workspace-features`
- Statement: When an MCP connection is desired and enabled, however it entered the workspace — added, authored inline, adopted from one agent's own native configuration, or supplied by an installed Pack — reconciliation shall write it to the native configuration of every configured agent that can represent it, shall account for every configured agent and distinguish unsupported native scope from known native support whose AXM writer or destination is unverified rather than omitting either, shall judge whether each agent's entry is current from its decoded native value and report a hand-edited entry as stale under one reason code in every inspection surface, shall repair it without further change on the next run, shall write no connection that is configured as disabled, and shall disable or remove only selected named entries when desired state explicitly disables them or a targeted withdrawal captures the declaration before removing it. Removing a declaration or agent, renaming, and lost Pack reachability alone shall preserve native registrations. Declaration authority shall create missing entries, leave equal decoded entries unchanged, and completely replace different or previously marked entries without adoption.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example, decision-table
- Derived from: `cli/mcps/adopt/adoption-reaches-every-configured-agent`, `cli/mcps/inline-lifecycle-is-idempotent`, `cli/mcps/inline-authority-is-operation-coherent`, `cli/activation-follows-desired-state`
- Assumptions: Claude Code and Cursor keep distinct project-scope MCP configuration files, so two native files observe two agents.; An unmanaged server declared in one agent's own configuration file is the only shape adoption records, so one such declaration stands for every adopted entry.; Amp has catalogued native MCP support without a verified AXM writer, while Hermes has no project-scope MCP support; these exercise different availability outcomes.; A Pack supplies a member's acquisition route while settings retain its selected distribution, so one such Pack stands for every Pack-supplied connection.
- Additional evidence: process via [`apps/cli-e2e/src/activation-lifecycle.e2e.test.ts`](../apps/cli-e2e/src/activation-lifecycle.e2e.test.ts) — Drives every catalog extension type — including the mcp-server and pack types that cannot be sourced from a local package in memory — through authored creation, disable, enable, and uninstall in the real CLI process, proving preview purity, preview/apply agreement, native agent files, and lint-clean workspace state after each phase, and projects one MCP server's activation into every configured agent's native configuration.
- Source: [`packages/core/workspace-features/src/sync/mcps/projects-to-every-configured-agent.spec.ts`](../packages/core/workspace-features/src/sync/mcps/projects-to-every-configured-agent.spec.ts)

##### Knowledge relative links require compatible native instruction bases

- Requirement: `workspace/knowledge/relative-links-require-compatible-native-bases`
- Owner: `workspace-kernel`
- Statement: When publishing Knowledge discovery through native instruction aliases, AXM shall verify that relative links have the same resolved base for every configured applicable reader, or refuse before mutation when a differing native base lacks evidenced link-resolution semantics; a populated conditional alias with unknown applicability shall not be treated as safely absent.
- Class: functional
- Role: experience
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Real temporary directories and aliases expose relative-link base differences.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/projection/knowledge/relative-links-require-compatible-native-bases.spec.ts`](../packages/core/workspace-kernel/src/projection/knowledge/relative-links-require-compatible-native-bases.spec.ts)

### Goal: authoring-and-creation

Extension authors can create, evolve, and version workspace-authored extensions with explicit authority transitions.

#### Functional

##### Adopt declares an undeclared authored extension where it already is

- Requirement: `cli/adopt/declares-authored-extension-in-place`
- Owner: `workspace-features`
- Statement: When a person adopts an identity whose valid, identity-matching extension already sits at its authoring location and no workspace declaration or installed copy of it exists, AXM shall add an enabled workspace declaration and realize its projections without moving content or writing a lockfile row, shall report that declaration without writing anything in preview, and shall refuse without changes when the name is already declared, the manifest is invalid or names another identity, or an installed copy also exists.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: In-place adoption is a decision of the authoring use case over real directories: a temporary project workspace shows the authored bytes untouched, the declaration added, the lockfile without a row, and the agent projection realized — none of which a double could stand in for.
- Methods: example, decision-table
- Derived from: `cli/adopt/moves-package-into-workspace-authorship`, `apps/cli/src/root/adopt/command.ts`
- Supersedes: `cli/adopt/declares-authored-package-in-place`
- Source: [`packages/core/workspace-features/src/authoring/adopt/declares-authored-extension-in-place.spec.ts`](../packages/core/workspace-features/src/authoring/adopt/declares-authored-extension-in-place.spec.ts)

##### Adopt moves an existing extension into workspace authorship

- Requirement: `cli/adopt/moves-extension-into-workspace-authorship`
- Owner: `workspace-features`
- Statement: When a person adopts an existing AXM extension into an unoccupied authoring location, AXM shall preserve its content in the workspace authoring directory, retain its declared activation (enabling a previously undeclared extension), and remove the acquired copy and its external resolution. AXM shall refuse to move a retained package shared by other accepted components or desired consumers, preserving their content and bindings.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Adoption is a decision of the authoring use case over real directories: a temporary project workspace shows the acquired copy gone, the authored copy byte-identical, the declaration rewritten, and the retired lockfile row — none of which a double could stand in for.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/adopt/command.ts`
- Supersedes: `cli/adopt/moves-package-into-workspace-authorship`
- Source: [`packages/core/workspace-features/src/authoring/adopt/moves-extension-into-workspace-authorship.spec.ts`](../packages/core/workspace-features/src/authoring/adopt/moves-extension-into-workspace-authorship.spec.ts)

##### Authoring commands use the project workspace

- Requirement: `cli/authoring-uses-project-workspace`
- Owner: `cli`
- Statement: Commands that create or change authored extensions shall operate in the selected project workspace and reject a user-scope selector without changing either workspace.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Boundary rationale: The registered command tree is where an authoring route declares its project-workspace boundary and declines a scope selector, and it is reachable in process; the built-CLI refusals and the authored content they leave behind are bound evidence at apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts.
- Methods: contract, example
- Derived from: `apps/cli/src/root/scope-contract.ts`, `apps/cli/src/app.test.ts`, `apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts`](../apps/cli-e2e/src/authoring-uses-project-workspace.e2e.test.ts) — Only a real invocation shows a scope selector refused before the command runs and the authored package landing in the selected project directory while a populated user workspace is left untouched.
- Source: [`apps/cli/src/root/authoring-uses-project-workspace.spec.ts`](../apps/cli/src/root/authoring-uses-project-workspace.spec.ts)

##### Creation refuses existing declarations and authored content

- Requirement: `cli/creation-refuses-existing-content`
- Owner: `workspace-features`
- Statement: When a new-extension command targets a name that is already configured or an authoring directory that already contains content, AXM shall refuse creation without replacing existing files or workspace declarations.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The create-only refusal is settled by the creation use case before its transaction opens, so a real project directory shows the typed refusal for every type and a byte-identical tree.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/create-preflight.ts`, `packages/core/workspace-features/src/authoring/create/create-extension.ts`
- Source: [`packages/core/workspace-features/src/authoring/creation-refuses-existing-content.spec.ts`](../packages/core/workspace-features/src/authoring/creation-refuses-existing-content.spec.ts)

##### Creation uses the configured workspace owner

- Requirement: `cli/creation-uses-configured-workspace-ownership`
- Owner: `workspace-features`
- Statement: When a person creates an extension, AXM shall use the owner configured in the selected workspace scope, accept an explicitly requested owner with or without its leading @, record an explicitly requested owner as that scope's owner when it configures none, and refuse creation before changing workspace content when no owner is configured and none is requested or when the requested owner differs from the configured one; every applied creation leaves the scope's configured owner equal to the created package's owner, and a previewed creation records none.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Ownership is one decision the authoring feature makes over the selected scope's settings, so each row is observable in a real project directory: the owner the manifest carries, the owner the settings record, and the byte-identical tree a refusal leaves behind.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/create/authoring-owner.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/authoring/creation-uses-configured-workspace-ownership.spec.ts`](../packages/core/workspace-features/src/authoring/creation-uses-configured-workspace-ownership.spec.ts)

##### Demote returns an authored extension to the selected external source

- Requirement: `cli/demote/replaces-workspace-source-with-selected-source`
- Owner: `workspace-features`
- Statement: When a person demotes a workspace-authored extension to a valid external source, AXM shall replace workspace source authority with that source and its content, selecting within the effective constraint the replacement's range and every Pack that requires the extension intersect, while preserving the configured activation state and reporting any release-age exception that admits the replacement, and shall refuse a workspace replacement source, a target that is not workspace authored, or a replacement whose effective constraint admits no version.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/demote/command.test.ts`
- Assumptions: Pack and MCP transitions use registry sources and the other types use local sources; additional registry and Git acquisition behavior is verified by its owning source requirements.
- Source: [`packages/core/workspace-features/src/lifecycle/demote/replaces-workspace-source-with-selected-source.spec.ts`](../packages/core/workspace-features/src/lifecycle/demote/replaces-workspace-source-with-selected-source.spec.ts)

##### Fork creates a distinct workspace extension while preserving its source

- Requirement: `cli/fork/creates-distinct-workspace-extension`
- Owner: `workspace-features`
- Statement: When a person forks one managed AXM extension, AXM shall preserve the source and all payload bytes except the source's root CHANGELOG.md, which the fork leaves out and reports unless the manifest names it as content, while creating a workspace-authored extension of the same type under the requested identity, initially disabled unless activation is requested or already configured.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Forking is a decision of the authoring use case: it reads a real package from a real directory and publishes a real canonical package, so a temporary project workspace observes every byte the operation copied, rewrote, and left alone.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts`, `apps/cli/src/root/fork/command.ts`
- Supersedes: `cli/fork/creates-distinct-workspace-package`
- Assumptions: Forks made by earlier CLIs keep their source's root CHANGELOG.md, so their version history still describes the source's releases.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/authoring/fork/creates-distinct-workspace-extension.spec.ts`](../packages/core/workspace-features/src/authoring/fork/creates-distinct-workspace-extension.spec.ts)

##### Fork refuses ambiguous sources and incompatible or occupied destinations

- Requirement: `cli/fork/refuses-ambiguous-or-conflicting-extensions`
- Owner: `workspace-features`
- Statement: When a fork cannot identify one source extension of the requested type or its destination already contains content, AXM shall refuse the operation without changing source extensions, destination content, or workspace declarations.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Each refusal is a decision the fork use case settles before it stages anything, so a real project workspace shows both the typed refusal and that not one byte of the source or the destination moved.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/fork-extension-directory.test.ts`, `apps/cli/src/root/fork/command.ts`
- Supersedes: `cli/fork/refuses-ambiguous-or-conflicting-packages`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/authoring/fork/refuses-ambiguous-or-conflicting-extensions.spec.ts`](../packages/core/workspace-features/src/authoring/fork/refuses-ambiguous-or-conflicting-extensions.spec.ts)

##### Native Hook export preserves a self-contained implementation without private configuration

- Requirement: `cli/hooks/export/creates-safe-native-bundle`
- Owner: `workspace-features`
- Statement: Export shall create a new native bundle using the projection serializer for an explicitly selected implementation, preserve declared runtime resources and package provenance, and omit AXM ownership and consumer state. It shall refuse configuration-dependent commands, absolute workstation arguments, unsafe or occupied destinations, and content changed after preparation.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The production exporter and native importer run on an isolated filesystem, observing source bytes, exported protocol fields, destination collisions and unchanged preview state.
- Methods: example, decision-table
- Assumptions: The exported commands run with the bundle root as their working directory; export does not activate them in a native host.
- Source: [`packages/core/workspace-features/src/authoring/hooks/exports-self-contained-native-bundles.spec.ts`](../packages/core/workspace-features/src/authoring/hooks/exports-self-contained-native-bundles.spec.ts)

##### Native Hook import preserves its source and creates an inactive extension

- Requirement: `cli/hooks/import/preserves-native-source`
- Owner: `workspace-features`
- Statement: Importing a supported native command bundle shall preserve original registrations and declared resource bytes without executing them, create an inactive authored Hook with native protocol and source provenance, and report the duplicate-execution risk of enabling it. Unsupported commands and escaping resources shall be refused before package creation.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The production import use case runs against a temporary project directory; byte snapshots distinguish source preservation, pure preview, and create-only inactive authorship.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/authoring/import/hooks-preserve-native-source.spec.ts`](../packages/core/workspace-features/src/authoring/import/hooks-preserve-native-source.spec.ts)

##### Creating a hook records editable workspace content

- Requirement: `cli/hooks/new/creates-inactive-workspace-content`
- Owner: `workspace-features`
- Statement: When a person creates a hook, AXM shall create its manifest and a runnable starter entrypoint for the requested runtime in the workspace authoring directory, bind it to the requested native protocol and event with its explicit matcher, register it as inactive workspace-authored content with applicable and nonapplicable fixtures, and leave native agent configurations unchanged.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The manifest, the entrypoint, the declaration, and the agent hook configuration are all written by the creation use case over the workspace-state services; a real project directory observes each one.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/create/scaffolds/hook.ts`
- Supersedes: `cli/hooks/new/creates-enabled-workspace-content`
- Source: [`packages/core/workspace-features/src/authoring/create/hooks/creates-inactive-workspace-content.spec.ts`](../packages/core/workspace-features/src/authoring/create/hooks/creates-inactive-workspace-content.spec.ts)

##### Creating a knowledge bundle records editable workspace content

- Requirement: `cli/knowledge/new/creates-enabled-workspace-content`
- Owner: `workspace-features`
- Statement: When a person creates a knowledge bundle, AXM shall create its manifest declaring the Open Knowledge Format and its bundle root, create a starter bundle index under that root, carry a supplied description into the manifest, and register the bundle as enabled workspace-authored content.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The manifest, the bundle index, and the declaration are all written by the creation use case over the workspace-state services; a real project directory observes each one.
- Methods: example
- Derived from: `packages/core/workspace-features/src/authoring/create/scaffolds/knowledge.ts`
- Source: [`packages/core/workspace-features/src/authoring/create/knowledge/creates-enabled-workspace-content.spec.ts`](../packages/core/workspace-features/src/authoring/create/knowledge/creates-enabled-workspace-content.spec.ts)

##### MCP adoption and extension import have separate command grammars

- Requirement: `cli/mcps/adoption-and-import-are-distinct`
- Owner: `cli-e2e`
- Statement: The mcps adopt command shall adopt selected native servers as inline entries in project or user scope. The mcps import command shall convert only the native server selected by its required name positional into the required project-workspace target extension, disabled unless --enable is supplied. Both routes shall preview without writes. Import shall refuse a missing or conflicting selection and native commands that cannot be represented losslessly. An import missing a required positional shall fail as a usage error before reading workspace state.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: process; selection: per-change
- Boundary rationale: Only the built CLI establishes that the two published routes parse different inputs, select the intended native server, and preserve unselected content.
- Methods: example, decision-table
- Derived from: `cli/mcps/adopt/selected-batch-is-atomic`, `cli/mcps/adopt/preview-is-pure`, `cli/mcps/import/creates-authored-package-from-native-server`, `cli/mcps/import/package-enablement-is-explicit`
- Source: [`apps/cli-e2e/src/mcp-adoption-and-import-are-distinct.spec.ts`](../apps/cli-e2e/src/mcp-adoption-and-import-are-distinct.spec.ts)

##### A native MCP connection can become an authored extension

- Requirement: `cli/mcps/import/creates-authored-extension-from-native-server`
- Owner: `workspace-features`
- Statement: Given one unmanaged native connection defined by an HTTP URL and optional non-secret literal headers, mcps import <name> <extension> shall create a workspace-authored MCP extension under the supplied fully qualified MCP name with the same URL and headers.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Reading the native definition, writing a schema-valid manifest under the supplied identity, and recording the workspace declaration are all decisions of the import use case; a real project directory observes each one without a built binary.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/mcps/import.ts`, `apps/cli-e2e/src/fork-import.e2e.test.ts`, `cli/creation-uses-configured-workspace-ownership`, `cli/authoring-uses-project-workspace`
- Supersedes: `cli/mcps/import/creates-authored-package-from-native-server`
- Open questions: Which native transports and configuration fields beyond the represented HTTP URL and headers must extension conversion support without loss?; May a conversion replace an existing configured connection under the target name, and how should existing authored content be treated? The current configured-source transition is an observation, not a new fallback policy.
- Limitation: These examples verify conversion of connection configuration without contacting the remote MCP service or exercising credentials. Retires when: Add evidence under accepted transport and credential obligations when those additional conversion conditions are decided.
- Source: [`packages/core/workspace-features/src/authoring/import/creates-authored-extension-from-native-server.spec.ts`](../packages/core/workspace-features/src/authoring/import/creates-authored-extension-from-native-server.spec.ts)

##### Imported extensions are enabled only by an explicit request

- Requirement: `cli/mcps/import/extension-enablement-is-explicit`
- Owner: `workspace-features`
- Statement: The --enable option of mcps import shall enable the converted extension when supplied and leaving it disabled when omitted.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Activation is carried on the conversion request and settled by the import use case: a real project directory shows the persisted declaration and the native configurations the conversion reconciled, without a built binary.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/mcps/import.ts`, `apps/cli-e2e/src/mcp-adoption-and-import-are-distinct.spec.ts`, `apps/cli-e2e/src/fork-import.e2e.test.ts`, `cli/mcps/projects-to-every-configured-agent`
- Supersedes: `cli/mcps/import/package-enablement-is-explicit`
- Source: [`packages/core/workspace-features/src/authoring/import/extension-enablement-is-explicit.spec.ts`](../packages/core/workspace-features/src/authoring/import/extension-enablement-is-explicit.spec.ts)

##### Creating an MCP extension leaves the connection inactive

- Requirement: `cli/mcps/new/creates-inactive-workspace-content`
- Owner: `workspace-features`
- Statement: For a free name, mcps new shall create an editable workspace manifest without an inferred distribution and a disabled declaration without modifying native configuration or claiming an existing native registration.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: A real workspace exposes both new files and any unintended changes to shared or private native configurations.
- Methods: example
- Derived from: `packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts`
- Supersedes: `cli/mcps/new/creates-enabled-workspace-content`
- Source: [`packages/core/workspace-features/src/authoring/create/mcp-connections/creates-inactive-workspace-content.spec.ts`](../packages/core/workspace-features/src/authoring/create/mcp-connections/creates-inactive-workspace-content.spec.ts)

##### Native imports create workspace extensions without changing original content

- Requirement: `cli/native-imports-preserve-content-and-source`
- Owner: `workspace-features`
- Statement: When a person imports native Skill or Subagent content, AXM shall preserve the original source and its instructions while creating the requested workspace extension. A new Subagent shall preserve the complete native definition and native identity and start disabled unless activation is requested. Existing Skill activation shall be preserved. A managed source or mismatched target type shall be refused.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Preservation and activation are decisions of the import use case over real files: a temporary project workspace shows the native source byte-identical, the converted package's instructions intact, and the projection present exactly when the import ends up enabled.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/import-native-extension-directory.test.ts`, `apps/cli/src/root/import/command.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/authoring/native-imports-preserve-content-and-source.spec.ts`](../packages/core/workspace-features/src/authoring/native-imports-preserve-content-and-source.spec.ts)

##### New extensions start at one initial version

- Requirement: `cli/new-extensions-start-at-one-initial-version`
- Owner: `workspace-features`
- Statement: When a person creates, forks, or imports an extension, AXM shall give the new workspace extension version 0.1.0 regardless of its extension type.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: The initial version is the value the authoring feature writes into the new package's manifest, so a real project directory shows it for every extension type a person can create.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/initial-version.ts`, `apps/cli/help/topics/authoring.md`
- Supersedes: `cli/new-packages-start-at-one-initial-version`
- Assumptions: The fork and native-import examples of their own specifications observe the same version for forked and imported extensions.
- Source: [`packages/core/workspace-features/src/authoring/new-extensions-start-at-one-initial-version.spec.ts`](../packages/core/workspace-features/src/authoring/new-extensions-start-at-one-initial-version.spec.ts)

##### Every extension type records an optional discovery summary

- Requirement: `cli/new/records-discovery-summary`
- Owner: `workspace-features`
- Statement: Every type-specific new command shall accept one optional --description listing and search summary and record it in the authored manifest. Skills shall also record it in SKILL.md frontmatter. Omission shall preserve each type's existing scaffold description or absence.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production authoring reads and changes a native temporary workspace; file snapshots observe source preservation, declarations and realized outputs.
- Methods: decision-table
- Source: [`packages/core/workspace-features/src/authoring/create/records-discovery-summary.spec.ts`](../packages/core/workspace-features/src/authoring/create/records-discovery-summary.spec.ts)

##### Adding an installed extension to an authored pack records it as a pack dependency

- Requirement: `cli/packs/add/records-member-as-pack-dependency`
- Owner: `workspace-features`
- Statement: When a person adds a versioned installed extension to a workspace-authored pack, AXM shall record a dependency whose lower bound is the member’s accepted installed version, or its manifest version when workspace authored.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The version a dependency records is read from the workspace's own accepted resolution or authored manifest, and written into the pack manifest by the membership use case; a real project directory observes both sides.
- Methods: example
- Derived from: `cli/packs/authored-packs-expand-membership`
- Supersedes: `cli/packs/authored-packs-expand-membership`
- Additional evidence: process via [`apps/cli-e2e/src/packs.e2e.test.ts`](../apps/cli-e2e/src/packs.e2e.test.ts) — Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.
- Source: [`packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-records-member-as-pack-dependency.spec.ts`](../packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-records-member-as-pack-dependency.spec.ts)

##### Pack add selects the requested members without confusing shared names

- Requirement: `cli/packs/add/selects-members-without-ambiguity`
- Owner: `workspace-features`
- Statement: When adding dependencies to an authored pack, AXM shall resolve the configured pack by its local name or unique full identity, add only members selected by full identity or an unambiguous name or name pattern, and refuse ambiguous or unmatched selections without editing the pack.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Selection is decided by the membership use case over the workspace's own desired state; a real project directory shows both which dependencies the manifest gained and that a refused selection left every byte alone.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/pack-membership/configured-pack-selector.ts`, `packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts`
- Source: [`packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-selects-members-without-ambiguity.spec.ts`](../packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-selects-members-without-ambiguity.spec.ts)

##### Creating a pack records workspace authorship with an empty dependency graph

- Requirement: `cli/packs/new/records-workspace-authorship`
- Owner: `workspace-features`
- Statement: When a person creates a workspace-authored pack, AXM shall record it in workspace settings as workspace authored, write its manifest with an empty dependency graph, and shall not record an accepted resolution for it.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Authorship is settings-authoritative: the declaration, the manifest, and the absence of an accepted resolution are all decided by the creation use case over the workspace-state services.
- Methods: example
- Derived from: `cli/packs/authored-packs-expand-membership`
- Supersedes: `cli/packs/authored-packs-expand-membership`
- Additional evidence: process via [`apps/cli-e2e/src/packs.e2e.test.ts`](../apps/cli-e2e/src/packs.e2e.test.ts) — Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.
- Source: [`packages/core/workspace-features/src/authoring/create/packs/new-pack-records-workspace-authorship.spec.ts`](../packages/core/workspace-features/src/authoring/create/packs/new-pack-records-workspace-authorship.spec.ts)

##### Pack remove changes only the selected dependency declarations

- Requirement: `cli/packs/remove/removes-only-selected-dependencies`
- Owner: `workspace-features`
- Statement: When a person removes matching dependencies from a workspace-authored pack, AXM shall remove only those manifest entries while preserving installed member content and direct workspace declarations, and shall refuse an unmatched selector or an externally sourced pack without changing the manifest.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The manifest edit and everything it must leave alone — acquired member content, settings, the lockfile — are all observable in a real project directory the membership use case writes through.
- Methods: example, decision-table
- Derived from: `packages/core/workspace-features/src/authoring/pack-membership/edit-pack-dependencies.test.ts`, `packages/core/workspace-features/src/authoring/pack-membership/change-pack-membership.ts`
- Source: [`packages/core/workspace-features/src/authoring/pack-membership/remove-from-pack-removes-only-selected-dependencies.spec.ts`](../packages/core/workspace-features/src/authoring/pack-membership/remove-from-pack-removes-only-selected-dependencies.spec.ts)

##### Unpack keeps members installed as direct declarations

- Requirement: `cli/packs/unpack/promotes-members-without-overwriting-direct-intent`
- Owner: `workspace-features`
- Statement: When a person unpacks a configured pack with complete member resolutions, AXM shall preserve its installed leaf members as direct workspace declarations, retain existing direct declarations unchanged, carry a configuration-only member entry's preferences into the declaration it creates rather than treating that entry as an existing declaration, and remove the pack declaration.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/unpack/unpack-promotes-members-without-overwriting-direct-intent.spec.ts`](../packages/core/workspace-features/src/lifecycle/unpack/unpack-promotes-members-without-overwriting-direct-intent.spec.ts)

##### Unpack refuses missing packs and members without usable resolutions

- Requirement: `cli/packs/unpack/refuses-incomplete-membership`
- Owner: `workspace-features`
- Statement: When a requested pack is absent or its membership and accepted member identities cannot be established, AXM shall refuse unpacking without changing workspace declarations, installed content, or accepted resolutions.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/unpack/unpack-refuses-incomplete-membership.spec.ts`](../packages/core/workspace-features/src/lifecycle/unpack/unpack-refuses-incomplete-membership.spec.ts)

##### Creating a rule records editable workspace content

- Requirement: `cli/rules/new/creates-enabled-workspace-content`
- Owner: `workspace-features`
- Statement: When a person creates a rule, AXM shall create its manifest and starter body in the workspace authoring directory, carry the requested title into both, register it as enabled workspace-authored content, and project it into the shared instruction surface agents read.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The manifest, the body, the declaration, and the instruction projection are all written by the creation use case over the workspace-state services; a real project directory observes each one.
- Methods: example
- Derived from: `packages/core/workspace-features/src/authoring/create/scaffolds/rule.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/authoring/create/instructions/creates-enabled-workspace-content.spec.ts`](../packages/core/workspace-features/src/authoring/create/instructions/creates-enabled-workspace-content.spec.ts)

##### A new skill is scaffolded for the shared Skill policy location and every configured agent

- Requirement: `cli/skills/new/scaffolds-for-every-configured-agent`
- Owner: `workspace-features`
- Statement: When a skill is created, AXM shall create its manifest, content, and enabled settings entry together, shall materialize it for the shared Skill policy location and every configured agent that can represent it, and shall report the same physical native units, aliases, configured consumers, and shared policy in preview and apply.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `agent-interoperability`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Creation is decided and executed inside extension-authoring over the workspace-state services; a real project directory observes the files an author would see without running the built CLI.
- Methods: example
- Derived from: `packages/core/workspace-features/src/authoring/create/create-extension.ts`, `apps/cli-e2e/src/cli-commands/skills/new/command.e2e.ts`
- Assumptions: Claude Code and Cursor declare distinct native project skill directories, so two agent locations observe two configured agents beside the shared Skill policy location.
- Source: [`packages/core/workspace-features/src/authoring/create/skills/scaffolds-for-every-configured-agent.spec.ts`](../packages/core/workspace-features/src/authoring/create/skills/scaffolds-for-every-configured-agent.spec.ts)

##### Native subagent imports preserve source identity and authored slot ownership

- Requirement: `cli/subagents/import/preserves-native-implementation-authority`
- Owner: `workspace-features`
- Statement: Subagent import shall require an explicit source runtime unless native location unambiguously identifies it, refuse contradictory runtime selection, and preserve complete native bytes and native identity. An import into an existing workspace-authored package shall fill only an empty runtime slot, preserving version, core, other implementations, and activation unless --enable is requested. It shall refuse acquired or undeclared existing targets, occupied slots, sources or targets changed after preparation, and enabled imports with configured agents but no compatible target, without changing workspace state. Disabled imports shall remain available without a compatible configured target.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real temporary source and workspace files observe byte preservation, slot ownership, activation and stale preparation refusals through the authoring use case.
- Methods: example, decision-table
- Derived from: `cli/native-imports-preserve-content-and-source`
- Additional evidence: platform via [`apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts`](../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts) — Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.
- Source: [`packages/core/workspace-features/src/authoring/import/subagents/native-implementation-import.spec.ts`](../packages/core/workspace-features/src/authoring/import/subagents/native-implementation-import.spec.ts)

##### A new subagent is scaffolded and rendered for every configured agent

- Requirement: `cli/subagents/new/scaffolds-for-every-configured-agent`
- Owner: `workspace-features`
- Statement: When a subagent is created, AXM shall create its manifest, portable instructions, and enabled settings entry together, shall render it for every configured agent that can represent it, and shall report the same package and declaration targets in preview and apply. If configured agents exist and none can materialize the package, creation shall refuse before changing workspace state.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `agent-interoperability`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Creation is decided and executed inside extension-authoring over the workspace-state services; a real project directory observes the renderings an author would see without running the built CLI.
- Methods: example
- Derived from: `packages/core/workspace-features/src/authoring/create/create-extension.ts`, `cli/skills/new/scaffolds-for-every-configured-agent`
- Assumptions: Claude Code and Cursor both render project-scope subagents into distinct directories, so two rendered files observe two configured agents.; Creation reports authored package content, its declaration, and each compiled native file in both preview and apply.
- Source: [`packages/core/workspace-features/src/authoring/create/subagents/scaffolds-for-every-configured-agent.spec.ts`](../packages/core/workspace-features/src/authoring/create/subagents/scaffolds-for-every-configured-agent.spec.ts)

##### Version accepts a rule or exact semantic version in one bump slot

- Requirement: `cli/version/accepts-rule-or-exact-version`
- Owner: `cli-e2e`
- Statement: The version command shall accept major, minor, patch, prerelease, or an exact semantic version in its required bump positional. Preview shall describe the same version without changing the workspace; apply shall change only the selected authored manifest version. The command shall reject set, ranges, unknown words, missing bumps, and extra version arguments as usage errors before reading invalid workspace settings.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: A built CLI process establishes the published positional grammar, parser error precedence, preview purity, and applied manifest behavior.
- Methods: example, decision-table
- Derived from: `cli/version/refuses-invalid-or-unowned-targets`, `apps/cli/src/root/version/command.ts`
- Supersedes: `cli/version/argument-errors-offer-runnable-recovery`
- Source: [`apps/cli-e2e/src/version-accepts-rule-or-exact-version.spec.ts`](../apps/cli-e2e/src/version-accepts-rule-or-exact-version.spec.ts)

##### Version changes the selected authored manifest while preserving other content

- Requirement: `cli/version/changes-only-the-authored-manifest-version`
- Owner: `workspace-features`
- Statement: When a person requests a supported version change for a workspace-authored extension, AXM shall update only that package manifest version to the requested semantic version, preserve other manifest fields and files, and leave bytes unchanged when the requested version is already current.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The version write runs inside the workspace transaction the use case opens, so a real project directory shows which bytes moved: the one manifest field, and nothing else in the package, the settings, or the lockfile.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/version/command.ts`
- Source: [`packages/core/workspace-features/src/authoring/version/changes-only-the-authored-manifest-version.spec.ts`](../packages/core/workspace-features/src/authoring/version/changes-only-the-authored-manifest-version.spec.ts)

##### Version refuses invalid versions and extensions outside workspace authorship

- Requirement: `cli/version/refuses-invalid-or-unowned-targets`
- Owner: `workspace-features`
- Statement: When a version request has an invalid target identity or version, or does not identify a matching workspace-authored extension, AXM shall refuse it without changing package content or workspace declarations.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Every one of these refusals is settled by the version use case before its transaction opens, so a real project workspace shows the typed refusal and a byte-identical tree.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/version/command.ts`
- Source: [`packages/core/workspace-features/src/authoring/version/refuses-invalid-or-unowned-targets.spec.ts`](../packages/core/workspace-features/src/authoring/version/refuses-invalid-or-unowned-targets.spec.ts)

##### A skill names another extension only through a declared relationship

- Requirement: `skills/lint/named-extensions-declared`
- Owner: `extension-content`
- Statement: When explicitly configured, AXM lint shall warn when a Skill's SKILL.md names a qualified extension identity other than its own that its manifest does not declare: a pack the manifest does not recommend, or any other extension when the manifest recommends no pack.
- Class: functional
- Role: experience
- Product goals: `authoring-and-creation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `knowledge/agent-extension-engineering/src/patterns/neighboring-intent.md`
- Assumptions: Membership of a recommended pack is not checked, because the lint run may not include that pack's manifest.
- Source: [`packages/core/extension-content/src/lint/catalog/skill/named-extensions-declared.spec.ts`](../packages/core/extension-content/src/lint/catalog/skill/named-extensions-declared.spec.ts)

#### Human factors

##### Authors can decide which files a release needs

- Requirement: `cli/help/publish-guidance-explains-file-selection`
- Owner: `cli`
- Statement: AXM authoring help shall lead authors to publication guidance that explains how a consumer workflow and the purpose of a file inform its inclusion in the candidate archive.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Boundary rationale: The bundled authoring and publish topics expose the documented decision and the preview command; a reader's file choices require separate observation.
- Methods: example
- Source: [`apps/cli/src/root/help/publish-guidance-explains-file-selection.spec.ts`](../apps/cli/src/root/help/publish-guidance-explains-file-selection.spec.ts)

##### Authors can distinguish designing a domain glossary from looking up a term

- Requirement: `extension-engineering/domain-glossary-guidance`
- Owner: `axm`
- Statement: The engineering pack shall show glossary authors how a consuming extension uses a knowledge concept with LLM-drafted, computationally derived, or hand-authored entries and route terminology lookups to the shared glossary.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The route check locates the authoring variants and the term reference. Reviewing the worked example establishes what the consumer can decide from it. Host selection requires separate evidence.
- Methods: static, review
- Assumptions: The engineering skill and knowledge bundle are available together.
- Source: [`scripts/agent-extension-engineering-domain-glossary.spec.ts`](../scripts/agent-extension-engineering-domain-glossary.spec.ts)

##### Authors can assess boundaries and interactions across sets of extensions

- Requirement: `extension-engineering/extension-set-guidance`
- Owner: `axm`
- Statement: The engineering pack shall preserve the caller’s selected extensions and route design or review of relationships across the full authored inventory, a pack’s members, or the extensions participating in a host request or event to the relevant change and request traces.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The authored skill and the knowledge entry points for design, overlapping intent, pack composition, and review expose routes to the exercises. Reading those routes does not exercise host skill selection.
- Methods: static, review
- Assumptions: The engineering skill and knowledge bundle are available together.
- Source: [`scripts/agent-extension-engineering-extension-sets.spec.ts`](../scripts/agent-extension-engineering-extension-sets.spec.ts)

##### Authors learn when an extension may name another extension

- Requirement: `extension-engineering/naming-neighbors-guidance`
- Owner: `axm`
- Statement: The engineering pack shall guide authors to name another extension only through a relationship the manifests declare, and otherwise to draw the boundary by the work that differs, from the skill authoring, extension set, and README guides.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The shipped pattern holds the rule and the guides an author follows link to it. Reading those routes does not exercise host skill selection.
- Methods: static, review
- Assumptions: The engineering skill and knowledge bundle are available together.
- Source: [`scripts/agent-extension-engineering-naming-neighbors.spec.ts`](../scripts/agent-extension-engineering-naming-neighbors.spec.ts)

##### Callers can select a recommended or alternative remedy in one reply

- Requirement: `extension-engineering/remedy-selection`
- Owner: `axm`
- Statement: Agent Extension Engineering review guidance shall let the caller select the displayed recommendation by finding number or a particular displayed alternative by finding number and remedy letter.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The knowledge pattern demonstrates the two selections and their distinct effects. Actual interpretation in a host requires a trial.
- Methods: static, review
- Assumptions: The caller has received a numbered finding with alternative remedies.
- Source: [`scripts/agent-extension-engineering-remedy-selection.spec.ts`](../scripts/agent-extension-engineering-remedy-selection.spec.ts)

##### Agent Extension Engineering reviews show the evidence behind their verdict

- Requirement: `extension-engineering/review-coverage`
- Owner: `axm`
- Statement: Every Agent Extension Engineering review shall place a coverage checklist immediately below its verdict, pairing each applicable emoji with a text label and tying each material check to confirming evidence, a numbered finding, the evidence still needed, or a material activity outside scope.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The sibling knowledge bundle supplies the report template. Static evidence checks its reader-facing example and status vocabulary. Host trials exercise the resulting reports.
- Methods: static, review
- Assumptions: The reviewer can access the agent-extension-engineering skill and its engineering knowledge bundle.
- Source: [`scripts/agent-extension-engineering-review-coverage.spec.ts`](../scripts/agent-extension-engineering-review-coverage.spec.ts)

##### Agent Extension Engineering guides extension reviews across issues, improvements, and pruning

- Requirement: `extension-engineering/review-guidance`
- Owner: `axm`
- Statement: Agent Extension Engineering shall guide reviewers to use applicable guides and patterns within the requested focus to identify grounded issues, improvements, and pruning opportunities where the agent can choose how to achieve the user's purpose with the evidence and authority available, retaining warranted constraints, identifying working behavior that shapes the proposed remedy or its verification, and leaving changes for the user's selection.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The authored skill and sibling knowledge bundle supply the review route and checklist. Host trials separately observe the resulting findings, scope, and selected edits.
- Methods: static, review
- Assumptions: The engineering pack's skill and knowledge bundle are available together.
- Source: [`scripts/agent-extension-engineering-review-guidance.spec.ts`](../scripts/agent-extension-engineering-review-guidance.spec.ts)

##### Extension reviews follow the caller's focus and available evidence

- Requirement: `extension-engineering/review-scope`
- Owner: `axm`
- Statement: Agent Extension Engineering review guidance shall preserve the caller's focus, distinguish evidence about a governed artifact from a defect attributable to the reviewed extension, and support choosing and explaining the scope of an open review from the extension's purpose, the change, and the available evidence. An open extension review shall account for README presence and first-use guidance at each independently discoverable extension in scope.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The shipped review guide expresses the decision. The trials recorded at commit b2fb39e26 under skills/axe/evals/2026-11-18 separately exercised open and focused reviews from pack and member entry points.
- Methods: static, review
- Assumptions: The reviewer has access to the engineering knowledge bundle.
- Source: [`scripts/agent-extension-engineering-review-scope.spec.ts`](../scripts/agent-extension-engineering-review-scope.spec.ts)

##### Callers can select the intended scope of an ambiguous package name

- Requirement: `extension-engineering/target-choice`
- Owner: `axm`
- Statement: When a package name remains ambiguous, Agent Extension Engineering and AXM shall offer the qualified matches through a native picker or labeled text replies, put a context-supported recommendation first when one exists, offer the whole displayed set when the operation permits it, and resume the requested operation only after selection.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The shared example exposes the text choices and their identities. Host trials separately exercise skill instructions, native input and continuation.
- Methods: static, review
- Source: [`scripts/extension-target-choice.spec.ts`](../scripts/extension-target-choice.spec.ts)

##### Teams can choose how to keep extension workflows usable as their workspace changes

- Requirement: `extension-engineering/workspace-management`
- Owner: `axm`
- Statement: The engineering pack shall route workspace policy questions to guidance on choosing and verifying a policy for the affected users and hosts according to who owns each extension, including in workspaces that author none, while routing first-use design to setup guidance and application of declared configuration to the workspace manager.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: Links and routes establish that the pack exposes the practice through its glossary, setup guide, index, and skill. Reader trials separately exercise selection, policy tradeoffs, and application.
- Methods: static, review
- Assumptions: The engineering skill and knowledge bundle are available together.
- Source: [`scripts/agent-extension-engineering-workspace-management.spec.ts`](../scripts/agent-extension-engineering-workspace-management.spec.ts)

##### Authors can design or review a workspace for its intended users

- Requirement: `extension-engineering/workspace-setup`
- Owner: `axm`
- Statement: The engineering pack shall route workspace design and review to guidance that assesses an intended user's workflow against workspace configuration and host evidence, using the workspace manager for state inspection and authorized changes.
- Class: human-factors
- Role: experience
- Product goals: `authoring-and-creation`
- Boundary: repository; selection: per-change
- Boundary rationale: The authored routes establish guide availability. The mixed-workspace trials separately exercise subject selection, evidence use, and scope in a host.
- Methods: static, review
- Assumptions: The engineering skill and knowledge bundle are available together.
- Source: [`scripts/agent-extension-engineering-workspace-setup.spec.ts`](../scripts/agent-extension-engineering-workspace-setup.spec.ts)

### Goal: extension-adoption

People and agents can find, install, update, and remove reusable extensions across coding agents through dependable product surfaces.

#### Functional

##### Discover identifies local recommendations when Registry lookup fails

- Requirement: `cli/discover/identifies-local-only-recommendations`
- Owner: `workspace-features`
- Statement: When the Registry cannot supply companion recommendations, AXM shall retain valid package-declared recommendations and explicitly report that Registry results are unavailable.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/discover/handler.test.ts`, `packages/core/workspace-features/src/discovery/discover.ts`
- Source: [`packages/core/workspace-features/src/discovery/discover/identifies-local-only-recommendations.spec.ts`](../packages/core/workspace-features/src/discovery/discover/identifies-local-only-recommendations.spec.ts)

##### Discover reports companions for actual project dependencies

- Requirement: `cli/discover/reports-companions-for-detected-dependencies`
- Owner: `workspace-features`
- Statement: When discovering companion extensions, AXM shall report Registry recommendations only for dependencies detected in the selected project, using observed installed identity, version, and metadata location for npm dependencies including ranges, aliases, linked workspace packages, local packages, and hoisted installations, preserving declaration provenance and the Registry-provided attestation information.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/discover/handler.test.ts`, `packages/core/workspace-features/src/discovery/discover.test.ts`
- Source: [`packages/core/workspace-features/src/discovery/discover/reports-companions-for-detected-dependencies.spec.ts`](../packages/core/workspace-features/src/discovery/discover/reports-companions-for-detected-dependencies.spec.ts)

##### Retained package source addresses preserve exclusive ownership

- Requirement: `cli/extensions/install/refuses-overlapping-package-addresses`
- Owner: `workspace-features`
- Statement: Before an install changes workspace state, AXM shall refuse distinct retained packages whose source-address paths coincide or overlap on supported filesystems, including case-insensitive spelling, and shall refuse an existing destination or replacement scratch path without accepted ownership. Repeated selected components of the same retained package shall share its address.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Derived from: `docs/architecture/extensions/source-compatible-distribution.md`
- Source: [`packages/core/workspace-features/src/lifecycle/install/refuses-overlapping-package-addresses.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/refuses-overlapping-package-addresses.spec.ts)

##### Explicit fixture execution produces bounded, attributable evidence

- Requirement: `cli/hooks/test/executes-declared-fixtures`
- Owner: `workspace-features`
- Statement: When a person explicitly tests a Hook extension, AXM shall execute only selected declared fixtures with bounded input, output, and duration; compare declared exit codes and output; omit raw process output from receipts; and record fixture evidence separately from native host invocation. Unknown fixture selection and invalid native JSON shall be refused before executing that fixture.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real child processes demonstrate exit status, output, deadlines, and persisted receipts.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts) — The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.
- Source: [`packages/core/workspace-features/src/authoring/hooks/executes-declared-fixtures.spec.ts`](../packages/core/workspace-features/src/authoring/hooks/executes-declared-fixtures.spec.ts)

##### Root install and the type command express the same durable intent

- Requirement: `cli/install-forms-express-same-intent`
- Owner: `workspace-features`
- Statement: When the same extension is installed, and then reinstalled at the same constraint, through the root install form and through its type-specific install form, both forms shall produce identical workspace configuration, identical canonical content, identical agent projections, and the same reported outcome.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: model
- Derived from: `cli/install/reinstall-is-idempotent`
- Supersedes: `cli/install/root-and-type-forms-express-same-intent`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/lifecycle/install/install-forms-express-same-intent.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/install-forms-express-same-intent.spec.ts)

##### An unattended first install establishes only selected management state

- Requirement: `cli/install/first-install-establishes-minimal-state`
- Owner: `cli-e2e`
- Statement: An explicit source install into an uninitialized scope where no prompt can open, or under preview, shall establish the explicit or project-detected agent configuration and selected extension in the same operation, without Registry authentication, bundled extras, instruction synchronization, or a recorded instruction-management choice. With no explicit or detected agents it shall refuse without writing state and permit retry with --agent where no prompt can open; a preview where one can shall ask which agents to configure after the person has selected what to install, shall not ask when that selection is cancelled or finds nothing to install, and shall write no state when the question is cancelled. Its report shall name native destinations accurately and, when a project install brings active Rules or Knowledge directly or through a Pack while the instruction-management choice is unrecorded, shall name the command that settles it. Preview, malformed existing settings or resolution locks, and an unowned native collision shall preserve existing content without accepting partial workspace state.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: process; selection: per-change
- Boundary rationale: A shipped CLI process owns first-use argument handling and workspace initialization; each case runs against isolated application and platform homes with no credentials.
- Methods: example, decision-table
- Open questions: Whether an unattended first install should instead take setup's unattended default and manage instruction files is undecided; it records no choice, so agents do not see Rules or Knowledge until setup settles it.
- Limitation: The agent question, its place after the selection, and its cancellation are exercised in process against a scripted screen at apps/cli/src/root/install/first-install-order.test.ts and apps/cli/src/root/shared/first-use.test.ts; the process examples here cover only the refusal where no prompt can open. Retires when: Add a first-install example that answers and cancels the agent question through a supported terminal process harness.
- Source: [`apps/cli-e2e/src/first-install-establishes-minimal-state.spec.ts`](../apps/cli-e2e/src/first-install-establishes-minimal-state.spec.ts)

##### A first install a person can answer sets the workspace up

- Requirement: `cli/install/first-install-sets-up-the-workspace`
- Owner: `cli`
- Statement: Where a prompt can open, an install applied into an uninitialized scope shall, after the person has selected what to install, offer compatible agents for a skill install when none were named, ask in one project instruction choice whether and from which file to manage instructions, summarize the selected extensions, source, configured agents and planned destinations separately from the workspace changes, and show the bundled AXM skill in the setup plan. Before approval AXM shall group the unsupported agent outputs identified by the plan for each extension type, naming the affected agents and, when only some extensions of a type are unsupported, the affected extensions. On approval AXM shall install the bundled skill within the setup transaction before installing the selected extensions. A cancelled or empty selection shall ask nothing further, and a cancelled question or declined plan shall write no state. For new skills AXM shall report the resulting delivery and a relevant inspection command.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The production first-use and install handlers run over native temporary directories; settings, instruction links and installed content establish the accepted setup outcome. Scripted questions do not establish terminal-emulator rendering.
- Methods: example
- Derived from: `cli/install/first-install-establishes-minimal-state`, `cli/setup/first-use-plan-and-migration`
- Open questions: A Skills-manager handoff into an uninitialized scope sets the workspace up the same way, but no example here exercises that route.
- Source: [`apps/cli/src/root/install/first-install-sets-up-the-workspace.spec.ts`](../apps/cli/src/root/install/first-install-sets-up-the-workspace.spec.ts)

##### Install observations follow committed fresh skill acquisitions

- Requirement: `cli/install/installed-skills-follow-settlement`
- Owner: `workspace-features`
- Statement: An explicit skill install shall expose one neutral observation per freshly acquired skill only after committed settlement with usable native output; preview, unchanged reapplication, repair, rollback, cancellation, and bootstrap shall expose none.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Derived from: `cli/install/apply-realizes-the-previewed-closure`
- Source: [`packages/core/workspace-features/src/lifecycle/install/installed-skills-follow-settlement.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/installed-skills-follow-settlement.spec.ts)

##### Installing an extension places its source content in the workspace

- Requirement: `cli/install/materializes-canonical-content`
- Owner: `workspace-features`
- Statement: When a person installs an acquirable extension, the install shall materialize the extension's canonical content inside the workspace's managed extension tree.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Supersedes: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Additional evidence: process via [`apps/cli-e2e/src/root-install.e2e.test.ts`](../apps/cli-e2e/src/root-install.e2e.test.ts) — Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.
- Source: [`packages/core/workspace-features/src/lifecycle/install/materializes-canonical-content.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/materializes-canonical-content.spec.ts)

##### Every native extension kind retains its Git package at the source address

- Requirement: `cli/install/retains-all-native-kinds-from-git`
- Owner: `workspace-features`
- Statement: Installing any of the seven native extension kinds from Git shall retain its complete package at the source host, repository, and package path. Reusing a retained snapshot shall respect an explicitly requested Git ref and shall not select components outside the requested path. Distinct native kinds co-located at one package root shall share one accepted snapshot and retained directory in project and user scopes, preserve existing selections when adding another kind, and remove the package only after its final selected consumer is removed.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Real local Git transport, package files, desired state, accepted lock state, and native outputs exercise every extension kind through the lifecycle boundary.
- Methods: example, decision-table
- Derived from: `extension-discovery/all-manifest-kinds-from-git-and-path`
- Additional evidence: process via [`apps/cli-e2e/src/update-source-selection.e2e.test.ts`](../apps/cli-e2e/src/update-source-selection.e2e.test.ts) — Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.
- Source: [`packages/core/workspace-features/src/lifecycle/install/retains-all-native-kinds-from-git.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/retains-all-native-kinds-from-git.spec.ts)

##### Every native extension kind retains its HTTPS archive package at the source address

- Requirement: `cli/install/retains-all-native-kinds-from-http-archives`
- Owner: `workspace-features`
- Statement: HTTPS ZIP and tar installs shall retain complete packages for all seven native kinds, share a package root across co-located selections in project and user scopes until its final consumer is removed, restore a wholly absent root from an unambiguous named repeat using only the accepted artifact bytes, and advance those bytes only on explicit update.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production HTTPS acquisition, package files, desired state, accepted lock state, and native outputs exercise every extension kind through the lifecycle boundary.
- Methods: example, decision-table
- Derived from: `extension-installability/source-family-policy-is-total`
- Source: [`packages/core/workspace-features/src/lifecycle/install/retains-all-native-kinds-from-http-archives.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/retains-all-native-kinds-from-http-archives.spec.ts)

##### Installation selects the requested extensions from what a source offers

- Requirement: `cli/install/selects-requested-source-extensions`
- Owner: `workspace-features`
- Statement: For an installable source, a request that names one or more of its extensions shall install exactly the discovered extensions its names or patterns match, in source order, and shall fail as not found without installing anything when no name matches, with external skills also selectable by exact source-relative path, including distinct same-name candidates; a source shall offer the extensions it authors and not the packages it holds from other publishers, which shall remain installable by name; a request that selects all shall install, without opening a selection interaction, every offered Pack and every other offered extension that no Pack among them brings, across the types the request covers; a request that both names extensions and selects all, and an unattended request that does neither, shall fail as usage guidance; a request that leaves the choice open where a selection interaction is available shall ask once across every type the source offers; and an extension chosen both directly and through a Pack shall keep both routes as one unit. An exact package locator shall constrain name patterns to that package, without duplicate selections or expansion to another type. One policy decides this for every installable type.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: decision-table, example
- Derived from: `packages/core/workspace-features/src/lifecycle/install/selection.ts`, `packages/core/workspace-features/src/lifecycle/install/install-extensions.ts`, `apps/cli-e2e/src/cli-commands/skills/install/command.e2e.ts`
- Supersedes: `cli/skills/install/selects-requested-source-skills`
- Assumptions: Discovery decides which of a source's packages it offers and which it holds from other publishers, under extension-discovery/workspace-sources-offer-their-authored-roots; selection takes that standing as given.
- Open questions: Must a request containing both matched and unmatched names install its matches, as it does today, or fail as a whole?
- Limitation: The source populations include a file Registry and local native trees with unique and same-name skills, two uniquely named subagents, and one mixed local source holding a Pack, its member, a rule, and an acquired skill. These examples do not establish discovery or selection through remote Git or HTTP Registry providers, native ownership conflicts, invalid sibling packages, or an actual interactive terminal session, and the remaining installable types are covered by the shared policy's ordinary tests rather than by an example here. Retires when: Add distinct source-provider and interaction evidence when those selection conditions are allocated; keep unresolved selector policies explicit until decided.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/lifecycle/install/selects-requested-source-extensions.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/selects-requested-source-extensions.spec.ts)

##### New-account sign-in opens account creation

- Requirement: `cli/login/new-account-opens-account-creation`
- Owner: `registry-access`
- Statement: When login requests a new account, AXM shall carry prompt=create on the browser authorization request and, when using a device code, tell the person to use Sign up on the sign-in page without changing the device verification link or emitting prose in machine output.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Browser selection creates a native loopback listener; the authorization and presentation ports are observed in memory.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts) — The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.
- Source: [`packages/supporting/registry-access/src/authentication/new-account-opens-account-creation.spec.ts`](../packages/supporting/registry-access/src/authentication/new-account-opens-account-creation.spec.ts)

##### An attached sign-in replaces one expired authorization transaction

- Requirement: `cli/login/replaces-an-expired-attached-sign-in-once`
- Owner: `registry-access`
- Statement: While a person remains attached to browser or device-code sign-in, AXM shall replace the first expired transaction once with fresh authorization material and announce the replacement, allow fifteen minutes for each browser transaction, stop on the second expiry without changing credentials, and never replace an expired transaction in machine-output or unattended sign-in.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Loopback examples acquire and release native HTTP listeners; device examples substitute the Registry and storage ports.
- Methods: example
- Limitation: The test clock advances real listener waits; these examples do not open an external browser or wait fifteen real minutes. Retires when: Combine with released browser sign-in verification.
- Source: [`packages/supporting/registry-access/src/authentication/replaces-an-expired-attached-sign-in-once.spec.ts`](../packages/supporting/registry-access/src/authentication/replaces-an-expired-attached-sign-in-once.spec.ts)

##### Browser sign-in uses the selected Registry's paired web origin

- Requirement: `cli/login/uses-matching-hosted-authorization-origin`
- Owner: `registry-access`
- Statement: When browser sign-in targets a Registry, AXM shall derive the authorization request origin and the expected callback issuer from that Registry's own origin, for the hosted Registries and for the paired local development surface.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/login/browser-sign-in-uses-the-local-web-surface`
- Supersedes: `cli/login/browser-sign-in-uses-the-local-web-surface`
- Assumptions: The hosted Registry and web origins are configured as the environment pairs exercised here.
- Limitation: In-memory evidence verifies request routing and issuer selection but does not establish availability of the deployed authorization endpoint, browser launch, callback exchange, or credential persistence. Retires when: Released CLI browser sign-in is verified against each deployed environment, and these examples are combined with live loopback journey evidence and cli/login/browser-completion-follows-credential-persistence.
- Source: [`packages/supporting/registry-access/src/authentication/uses-matching-hosted-authorization-origin.spec.ts`](../packages/supporting/registry-access/src/authentication/uses-matching-hosted-authorization-origin.spec.ts)

##### One registry MCP source supports multiple independently named local connections

- Requirement: `cli/mcps/install/local-connection-names-share-source-resolution`
- Owner: `workspace-features`
- Statement: Installing a Registry, Git, or local-path MCP extension under a local name with --as shall add one connection per name, sharing one accepted resolution per source, and shall use each local name verbatim as the agent-native key; updating or reinstalling any of those connections shall match its own accepted source rather than conflict with it.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts) — Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
- Source: [`packages/core/workspace-features/src/lifecycle/install/mcp-connections/local-connection-names-share-source-resolution.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/mcp-connections/local-connection-names-share-source-resolution.spec.ts)

##### Selected plugin MCP connections retain unchanged package authority

- Requirement: `cli/mcps/install/selected-plugin-connections-retain-package-authority`
- Owner: `workspace-features`
- Statement: AXM shall install explicitly selected portable plugin MCP connections under independent local names, retain unchanged package bytes and inactive components, preserve native connection selection independently from the local alias, and record the actual upstream source without inventing a publisher or package version. Restore and reinstall shall retain accepted package content; updating one selected connection shall reproject other selected connections sharing that package. Removing one connection shall retain the shared package until its last connection is removed.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Derived from: `docs/architecture/extensions/source-compatible-distribution.md`
- Source: [`packages/core/workspace-features/src/lifecycle/install/mcp-connections/selected-plugin-connections-retain-package-authority.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/mcp-connections/selected-plugin-connections-retain-package-authority.spec.ts)

##### Direct MCP installation warns about deprecation

- Requirement: `cli/mcps/install/warns-when-deprecated`
- Owner: `workspace-features`
- Statement: Installing a deprecated Registry MCP connection directly shall report its deprecation in the planned step and in the preview result without blocking the install.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/install/mcp-connections/warns-when-deprecated.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/mcp-connections/warns-when-deprecated.spec.ts)

##### Pack changes distinguish membership edits, extension removals and retained extensions

- Requirement: `cli/pack-operations-name-affected-members`
- Owner: `cli`
- Statement: Preview and successful completion shall count each extension a pack closure changes once by the change it makes, whether the command selected it or a pack reached it, count a shared member only once, count the members a membership edit or withdrawal affects separately from the pack, name the affected packs and members, and explain which remaining packs require an extension that an uninstall keeps.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Boundary rationale: The count and the identities visible in human output depend on the planned and settled artifacts. Reachability and actual withdrawals belong to the uninstall feature.
- Methods: example, decision-table
- Derived from: `cli/uninstall/removes-direct-route-and-recomputes-reachability`
- Source: [`apps/cli/src/pack-operations-name-affected-members.spec.ts`](../apps/cli/src/pack-operations-name-affected-members.spec.ts)

##### Creators can publish an existing directory without creating an AXM workspace

- Requirement: `cli/publish/existing-directory-needs-no-workspace-setup`
- Owner: `cli-e2e`
- Statement: The publish command shall accept an explicit existing-directory source and separate publisher identity/version without setup or an upstream AXM manifest. Preview and publication shall leave the creator directory and scope configuration unchanged. The resulting skill shall be installable through the ordinary Registry lifecycle with its selected original metadata, supporting files, and executable modes. Repeated source-relative include and exclude flags shall override inherited Git ignores without changing the creator source.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The built command owns first-use flags and runtime workspace resolution; a separate consumer process proves the archive can be installed.
- Methods: example
- Source: [`apps/cli-e2e/src/publish-existing-directory-without-setup.spec.ts`](../apps/cli-e2e/src/publish-existing-directory-without-setup.spec.ts)

##### Explicit publication preserves an existing skill directory under a publisher envelope

- Requirement: `cli/publish/existing-directory-uses-a-separate-envelope`
- Owner: `workspace-features`
- Statement: When a creator explicitly supplies an existing skill directory, a fully qualified skill identity, and an exact extension version, AXM shall publish the selected unchanged payload under a separate identity/version envelope without requiring an upstream AXM manifest, rewriting metadata, or claiming workspace authorship. Preview shall upload nothing; ordinary configured publication shall retain its authorship policy. The existing authorization, immutable-version, source-state, freshness, and settlement rules shall govern the publication, with source comparisons referring to original payload paths rather than generated envelope paths.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example, contract
- Source: [`packages/core/workspace-features/src/publishing/existing-directory-publication.spec.ts`](../packages/core/workspace-features/src/publishing/existing-directory-publication.spec.ts)

##### Management handoff transfers only verified selected installations

- Requirement: `cli/skills/handoff-preserves-selected-ownership`
- Owner: `workspace-features`
- Statement: Explicit Skills-manager handoff shall transfer selected verified native installations and their source tracking into AXM, retire only their former manager records, and preserve unrelated records and unknown fields. Modified installations and stale ownership evidence shall be refused without changing either manager's state; content or folder hashes shall never be treated as historical Git commits.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/handoff-preserves-selected-ownership.spec.ts`](../packages/core/workspace-features/src/lifecycle/handoff-preserves-selected-ownership.spec.ts)

##### HTTP skills retain accepted bytes through their lifecycle

- Requirement: `cli/skills/install/http-skills-retain-accepted-artifacts`
- Owner: `workspace-features`
- Statement: AXM shall reuse accepted HTTP skill references only for matching sources, entries, bindings, artifact URLs, kinds and digests, download each required artifact once per candidate, recognize verified gzip tar bytes even when labelled application/x-tar, preserve payloads and record their digests separately from tree integrity, restore and reinstall from the lock without consulting an index or accepting changed bytes, advance accepted content including supporting files only through explicit update, and withdraw owned native artifacts and accepted resolution on uninstall.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `trustworthy-distribution`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/install/skills/http-skills-retain-accepted-artifacts.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/skills/http-skills-retain-accepted-artifacts.spec.ts)

##### Pinned upstream skill layouts complete acquisition and management without conversion

- Requirement: `cli/skills/install/pinned-upstream-skills-complete-lifecycle`
- Owner: `workspace-features`
- Statement: For the pinned compatibility corpus, AXM shall install each selected upstream skill directory without rewriting its contents, retain its supporting files and native metadata, restore or explicitly update the accepted payload, and remove only its managed installation while preserving upstream source bytes.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `trustworthy-distribution`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Pinned upstream payloads exercise the public lifecycle services with real directories and agent projections; source instructions are data and are never executed.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/install/skills/pinned-upstream-skills-complete-lifecycle.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/skills/pinned-upstream-skills-complete-lifecycle.spec.ts)

##### Pinned source layouts retain one complete package at their source address

- Requirement: `cli/skills/install/retains-pinned-source-packages`
- Owner: `workspace-features`
- Statement: For the pinned Basecamp and Matt Pocock plugin layouts and native spot-spew layout, selected skills shall retain the complete package once at its host and repository path, activate only selected components, restore the shared accepted snapshot with one acquisition, and retire that package only after its last consumer is removed.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Recorded pinned layout facts and synthetic bodies travel through real local Git acquisition, filesystem retention, native projection, sync, and removal; the same package boundaries also verify placement for the recorded public source URLs.
- Methods: example, decision-table
- Derived from: `cli/skills/install/retains-plugin-package-context`
- Source: [`packages/core/workspace-features/src/lifecycle/install/skills/retains-pinned-source-packages.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/skills/retains-pinned-source-packages.spec.ts)

##### Selected plugin skills retain their upstream package context

- Requirement: `cli/skills/install/retains-plugin-package-context`
- Owner: `workspace-features`
- Statement: When a consumer selects a skill from a supported plugin package, AXM shall retain the complete package and its relative layout unchanged, share that retained package among selected components until the last accepted binding is removed, add components at the accepted package snapshot even when the upstream selector advances, atomically install or update all selected consumers of the package while retaining disabled activation state and refusing disappearance of a selected component, activate only the selected skills, and preserve that skill's contained links to package resources outside its component directory. If the target filesystem cannot realize that package context without changing the payload, AXM shall report the unsupported activation and roll back the installation.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `docs/architecture/extensions/source-compatible-distribution.md`
- Source: [`packages/core/workspace-features/src/lifecycle/install/skills/retains-plugin-package-context.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/skills/retains-plugin-package-context.spec.ts)

##### Uninstall removes direct intent and keeps state another desired route still reaches

- Requirement: `cli/uninstall/removes-direct-route-and-recomputes-reachability`
- Owner: `workspace-features`
- Statement: When a directly desired extension is uninstalled, AXM shall remove its direct acquisition declaration while retaining MCP distribution and input preferences for connections still reached through a Pack, remove its resolution and verified acquired content when no other desired route reaches it, realize activation and owned outputs from the remaining desired routes, report retained state, preserve authored inventory, refuse and roll back when final owner readback finds a required retained native unit changed, and leave state outside the necessary dependency and shared-output closure untouched.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/every-type-completes-the-shared-lifecycle`
- Supersedes: `cli/every-type-completes-the-shared-lifecycle`
- Additional evidence: process via [`apps/cli-e2e/src/activation-lifecycle.e2e.test.ts`](../apps/cli-e2e/src/activation-lifecycle.e2e.test.ts) — Drives every catalog extension type — including the mcp-server and pack types that cannot be sourced from a local package in memory — through authored creation, disable, enable, and uninstall in the real CLI process, proving preview purity, preview/apply agreement, native agent files, and lint-clean workspace state after each phase, and projects one MCP server's activation into every configured agent's native configuration.
- Additional evidence: process via [`apps/cli-e2e/src/root-install.e2e.test.ts`](../apps/cli-e2e/src/root-install.e2e.test.ts) — Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.
- Additional evidence: process via [`apps/cli-e2e/src/root-uninstall.e2e.test.ts`](../apps/cli-e2e/src/root-uninstall.e2e.test.ts) — Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/removes-direct-route-and-recomputes-reachability.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/removes-direct-route-and-recomputes-reachability.spec.ts)

##### Update advances the accepted resolution within durable intent

- Requirement: `cli/update/advances-resolution-within-intent`
- Owner: `workspace-features`
- Statement: Update of a desired Registry extension shall advance its accepted resolution and realized content to the newest version within its effective constraint — the intersection of its durable direct constraint with the range of every Pack that requires it — without changing axm.json or any other extension, shall be a no-op when already current, and when that intersection admits no version shall change nothing and report a conflict naming every contributor. Every type-group spelling of update shall be the root sweep narrowed to one type, so a range never selects a yanked release, a release under the minimum age is taken only under a declared exception or the one-shot override and is otherwise reported as held, an exception on an already accepted release remains an evaluation even when another member of its Pack advances, an unchanged resolution leaves missing or edited content untouched, and an entry pinned to a Git tag or commit is held unchanged while a newer tag is reported, while an entry that follows a Git branch is a no-op that acquires nothing while it is current and its branch has not moved, and advances to the commit the branch moved to once it moves. A bare declaration, one qualified by the configured Registry it binds to, and one qualified by another alias of the same endpoint shall advance identically and keep the author's spelling, while a binding that moves to another Registry endpoint between planning and apply shall commit nothing.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `workspace/desired-state/effective-constraint-has-one-owner`
- Additional evidence: process via [`apps/cli-e2e/src/http-registry.e2e.test.ts`](../apps/cli-e2e/src/http-registry.e2e.test.ts) — Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.
- Additional evidence: process via [`apps/cli-e2e/src/skills.e2e.test.ts`](../apps/cli-e2e/src/skills.e2e.test.ts) — Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.
- Source: [`packages/core/workspace-features/src/lifecycle/update/advances-resolution-within-intent.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/advances-resolution-within-intent.spec.ts)

##### An applied update names changelog versions and the file, never its text

- Requirement: `cli/update/changelog-pointer-names-versions-and-path`
- Owner: `cli`
- Statement: When an applied update row carries a changelog pointer, the human view shall print one line beneath that row, "CHANGELOG.md has entries for {versions}: {path}" or, with no versions, "CHANGELOG.md has no entries after {previous version}: {path}", and machine output shall carry the same row's optional changelog field with its path and versions under the unchanged plan-result-v4 contract; a row without a pointer, and every preview, shall print nothing new.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `privacy-and-consent`
- Boundary: memory; selection: per-change
- Boundary rationale: The line and the field derive only from the settled artifact; finding the installed file and its entries belongs to the update feature.
- Methods: example
- Derived from: `cli/update/points-to-the-installed-changelog`, `apps/cli/help/topics/machine-output.md`
- Assumptions: An added optional field leaves plan-result-v4 compatible, as the machine-output help states.
- Source: [`apps/cli/src/update-points-to-changelog-entries.spec.ts`](../apps/cli/src/update-points-to-changelog-entries.spec.ts)

##### Reinstall observations follow committed fresh skill acquisitions

- Requirement: `cli/update/reinstalled-skills-follow-settlement`
- Owner: `workspace-features`
- Statement: An update with --reinstall shall expose one neutral observation marked as reinstall for each freshly reacquired skill only after committed settlement with usable native output; preview, unchanged reapplication, rollback, and interruption shall expose none.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/install/installed-skills-follow-settlement`, `cli/update/reinstall-reacquires-accepted-content`
- Source: [`packages/core/workspace-features/src/lifecycle/update/reinstalled-skills-follow-settlement.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/reinstalled-skills-follow-settlement.spec.ts)

##### An explicit type selects the local name's configured identity

- Requirement: `cli/view/explicit-type-selects-the-local-identity`
- Owner: `workspace-features`
- Statement: When metadata is requested for an installed extension by local name with an explicit type, AXM shall use the Registry identity the workspace configured for that name and type, and shall reject a local name without --type before probing any workspace identity or Registry. An explicit type takes preference over a same-named entry of another type and to any accepted resolution recorded for another owner.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example
- Derived from: `packages/core/workspace-features/src/inspection/view/view-extension.ts`, `packages/core/workspace-kernel/src/sources/resolve-identifier.ts`
- Source: [`packages/core/workspace-features/src/inspection/view/explicit-type-selects-the-local-identity.spec.ts`](../packages/core/workspace-features/src/inspection/view/explicit-type-selects-the-local-identity.spec.ts)

##### View offers the extension type’s install command

- Requirement: `cli/view/offers-the-type-install-command`
- Owner: `cli`
- Statement: When viewing an installable extension, AXM shall offer an install command on the route that extension type's command group registers, so the suggestion can be run as printed.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: decision-table, example
- Derived from: `apps/cli/src/app.ts`, `packages/core/workspace-features/src/inspection/view/view-extension.ts`
- Source: [`apps/cli/src/root/view/offers-the-type-install-command.spec.ts`](../apps/cli/src/root/view/offers-the-type-install-command.spec.ts)

##### Public metadata can be viewed without management access

- Requirement: `cli/view/public-metadata-requires-no-management-access`
- Owner: `workspace-features`
- Statement: When viewing public extension metadata through the default Registry, AXM shall complete the read without a workspace, credentials, or a protected visibility-management request.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/view/handler.test.ts`, `packages/core/workspace-features/src/inspection/view/view-extension.ts`
- Source: [`packages/core/workspace-features/src/inspection/view/public-metadata-requires-no-management-access.spec.ts`](../packages/core/workspace-features/src/inspection/view/public-metadata-requires-no-management-access.spec.ts)

##### View retrieves metadata from the selected Registry

- Requirement: `cli/view/reads-the-selected-registry`
- Owner: `workspace-features`
- Statement: When viewing an extension, AXM shall retrieve its metadata from the explicitly named Registry or the configured default Registry when no name is supplied.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example
- Derived from: `apps/cli/src/root/view/handler.test.ts`, `packages/core/workspace-features/src/inspection/view/view-extension.ts`
- Source: [`packages/core/workspace-features/src/inspection/view/reads-the-selected-registry.spec.ts`](../packages/core/workspace-features/src/inspection/view/reads-the-selected-registry.spec.ts)

##### View reports deprecation and replacement availability

- Requirement: `cli/view/reports-deprecation-and-replacement-availability`
- Owner: `workspace-features`
- Statement: When viewing a deprecated extension, AXM shall report its reason and guidance while identifying an unavailable replacement without inventing a replacement identity.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/view/handler.test.ts`, `packages/core/workspace-features/src/inspection/view/view-extension.ts`
- Source: [`packages/core/workspace-features/src/inspection/view/reports-deprecation-and-replacement-availability.spec.ts`](../packages/core/workspace-features/src/inspection/view/reports-deprecation-and-replacement-availability.spec.ts)

##### View reports missing metadata without a success result

- Requirement: `cli/view/reports-missing-targets-and-fields`
- Owner: `workspace-features`
- Statement: When an extension or requested metadata field is unavailable, AXM shall report the missing target or field without emitting a successful metadata result.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example
- Derived from: `apps/cli/src/root/view/handler.test.ts`, `packages/core/workspace-features/src/inspection/view/view-extension.ts`
- Source: [`packages/core/workspace-features/src/inspection/view/reports-missing-targets-and-fields.spec.ts`](../packages/core/workspace-features/src/inspection/view/reports-missing-targets-and-fields.spec.ts)

##### Published Hook inspection reports exact version facts and prospective native outcomes

- Requirement: `cli/view/reports-published-native-hook-facts`
- Owner: `workspace-features`
- Statement: Viewing a published Hook shall validate the selected version's immutable archive and report its native implementations and prospective agent output statuses through the shared resolver. It shall distinguish published static facts from native invocation evidence, refuse invalid manifests or integrity mismatches, and never execute package code.
- Class: functional
- Role: experience
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/published-hook-access.e2e.test.ts`](../apps/cli-e2e/src/published-hook-access.e2e.test.ts) — The compiled CLI warms a remote Hook archive cache, then refuses its content after current access is revoked while public metadata stays available; the independent HTTP journal observes verification-purpose traffic.
- Source: [`packages/core/workspace-features/src/inspection/view/reports-published-native-hook-facts.spec.ts`](../packages/core/workspace-features/src/inspection/view/reports-published-native-hook-facts.spec.ts)

#### Human factors

##### Extension headings keep distinct identities and legible labels

- Requirement: `cli/extension-identities-stay-readable`
- Owner: `cli`
- Statement: AXM shall retain explicit text labels for the seven extension types, use distinct heading icons and colors in expressive output, mark the type within mixed operation and publication identifiers without repeating icons per row, keep terminal inks at 4.5:1 contrast or higher on their reference backgrounds and give warnings and errors precedence over decorative styling.
- Class: human-factors
- Role: experience
- Product goals: `extension-adoption`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The renderer emits terminal text and color values without a device.
- Methods: example
- Derived from: `cli/terminal-decoration-follows-the-destination`
- Assumptions: The dark and light reference backgrounds are #161616 and #ffffff.
- Source: [`apps/cli/src/screen/extension-identities-stay-readable.spec.ts`](../apps/cli/src/screen/extension-identities-stay-readable.spec.ts)

##### Choosing what to install from a source is one question

- Requirement: `cli/install/source-selection-is-one-question`
- Owner: `cli`
- Statement: Where a prompt can open and an install request leaves open what to take from a source, AXM shall identify the source when safe to display, state how many extensions of each type it offers and the category count for a single type spanning multiple categories, and ask one question listing all choices, Packs first. AXM shall distinguish types in a mixed list and same-name skills by source path, keep focused descriptions within the space left on the row, and show the extensions a picked Pack brings as included without counting them among those picked. AXM shall require at least one selection and leave workspace state unchanged on cancellation.
- Class: human-factors
- Role: experience
- Product goals: `extension-adoption`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The install handler discovers native source packages and observes unchanged workspace state after cancellation; scripted questions do not establish terminal-emulator rendering.
- Methods: example
- Derived from: `cli/install/selects-requested-source-extensions`, `cli/interactions-retain-context-and-disposition`
- Open questions: How should the question show an extension the workspace already desires, directly or through a Pack?
- Limitation: The scripted terminal replays keys through the production prompt. These examples do not establish behavior with a remote Git source. Retires when: Exercise source selection against a remote Git fixture.
- Source: [`apps/cli/src/root/install/source-selection-is-one-question.spec.ts`](../apps/cli/src/root/install/source-selection-is-one-question.spec.ts)

##### Decoration respects each destination and the user's terminal preferences

- Requirement: `cli/terminal-decoration-follows-the-destination`
- Owner: `cli`
- Statement: AXM shall decorate human headings on color terminals with the terminal palette or a selected light or dark truecolor palette, adding emoji only in Unicode output outside CI and quiet mode unless disabled independently with AXM_EMOJI. AXM_NO_ANIMATION shall disable transient drawing independently of prompts, color and static observations.
- Class: human-factors
- Role: experience
- Product goals: `extension-adoption`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Recording streams supply terminal facts to the production policy and renderer.
- Methods: decision-table
- Derived from: `cli/ascii-human-output-preserves-content`, `cli/non-tty-output-is-plain-and-unpadded`
- Source: [`apps/cli/src/screen/terminal-decoration-follows-the-destination.spec.ts`](../apps/cli/src/screen/terminal-decoration-follows-the-destination.spec.ts)

### Goal: knowledge-access

People and agents can discover concepts, commands, and contracts from the surface they are already using.

#### Functional

##### Every supported command describes its invocation and purpose

- Requirement: `cli/command-help-is-complete`
- Owner: `cli`
- Statement: Every supported command shall present help identifying its invocation, purpose, output class, supported operation modes and effects, result meanings, and exact offline schema discovery invocation, the rendered help tree shall list exactly the supported command paths, every authored parameter shall have a description of at most 88 characters excluding generated facts, every authored example shall parse against the registered command grammar with concrete arguments, and a help request shall reply without reading or changing project or user workspace state, even when that state is malformed.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`
- Boundary: memory; selection: per-change
- Boundary rationale: The registered command tree is where help completeness is decided, and it is reachable in process; the malformed-workspace clause needs a real invocation and is bound evidence at apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts.
- Methods: model, example
- Derived from: `cli/command-help-is-complete-and-alias-free`, `apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts`
- Supersedes: `cli/command-help-is-complete-and-alias-free`
- Additional evidence: binary via [`apps/cli-e2e/src/binary-smoke.e2e.test.ts`](../apps/cli-e2e/src/binary-smoke.e2e.test.ts) — Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.
- Additional evidence: process via [`apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts`](../apps/cli-e2e/src/help-ignores-workspace-state.e2e.test.ts) — A registered-tree walk cannot show what a help request does to a populated workspace; only a real invocation against malformed project and user state shows the reply arriving unchanged and nothing being written.
- Source: [`apps/cli/src/command-help-is-complete.spec.ts`](../apps/cli/src/command-help-is-complete.spec.ts)

##### Authoring help explains when to leave the method open

- Requirement: `cli/help/authoring-explains-agent-discretion`
- Owner: `cli`
- Statement: The authoring help topic shall explain when a method matters to the requested result and when it can be offered as an example, with an optional route to the canonical engineering principle.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `agent-interoperability`
- Boundary: repository; selection: per-change
- Boundary rationale: The bundled authoring topic contains the advice and the discovery route that ship with the CLI.
- Methods: example
- Source: [`apps/cli/src/root/help/authoring-explains-agent-discretion.spec.ts`](../apps/cli/src/root/help/authoring-explains-agent-discretion.spec.ts)

##### Extension command groups separate management from authoring

- Requirement: `cli/help/groups-type-commands-by-purpose`
- Owner: `cli`
- Statement: Each extension type shall present management before authoring, order the shared management commands as install, update, uninstall, list, show, check, enable, and disable, then its additional management commands, and order authoring as new, import when supported, additional authoring commands, and publish. Human and machine help shall preserve these groups and order. Expressive root help shall identify the seven type commands with their extension headings while keeping command names undecorated in machine help.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `extension-adoption`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Derived from: `cli/command-help-is-complete`
- Source: [`apps/cli/src/root/help/groups-type-commands-by-purpose.spec.ts`](../apps/cli/src/root/help/groups-type-commands-by-purpose.spec.ts)

##### Topic links keep canonical destinations and contextual explanations

- Requirement: `cli/help/topic-links-preserve-context`
- Owner: `cli`
- Statement: The help index shall use the canonical topic registry descriptions without terminal periods. Commands shall own contextual Learn More explanations rather than copy index descriptions. Every topic destination shall exist, and a command with a matching topic shall link to it. Human result suggestions shall retain the Next label.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Derived from: `cli/command-help-is-complete`
- Source: [`apps/cli/src/learn-more.spec.ts`](../apps/cli/src/learn-more.spec.ts)

##### Unknown help paths offer the nearest command help and topic discovery

- Requirement: `cli/help/unknown-paths-offer-contextual-recovery`
- Owner: `cli`
- Statement: When a help path does not resolve, AXM shall report not_found and suggest the longest valid canonical command prefix's help, or root help when no prefix resolves, followed by topic discovery.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`apps/cli/src/root/help/unknown-paths-offer-contextual-recovery.spec.ts`](../apps/cli/src/root/help/unknown-paths-offer-contextual-recovery.spec.ts)

##### Capabilities identify a captured corpus and refuse unavailable sources

- Requirement: `cli/knowledge/concepts/capabilities/reports-current-corpus-identity`
- Owner: `workspace-features`
- Statement: When reporting Knowledge discovery capabilities, AXM shall return current counts and a fingerprint from a ready captured corpus without health or readiness fields, and shall refuse changing or unavailable source capture with the same actionable outcomes as the sibling discovery operations.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `packages/core/workspace-features/src/knowledge-query/corpus/corpus-capabilities.ts`, `apps/cli/src/root/knowledge/json-output.test.ts`
- Supersedes: `cli/knowledge/concepts/status/reports-current-corpus-health`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/capabilities/reports-current-corpus-identity.spec.ts`](../packages/core/workspace-features/src/knowledge-query/capabilities/reports-current-corpus-identity.spec.ts)

##### Continuation cursors preserve query and corpus identity

- Requirement: `cli/knowledge/concepts/cursors-bind-query-and-corpus`
- Owner: `workspace-features`
- Statement: When continuing a Knowledge query, AXM shall return the next page without repeating prior concepts only while the cursor is well formed, no more than twenty-four hours old, and bound to the same query and selected corpus, otherwise requiring the caller to restart.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`, `apps/cli-e2e/src/knowledge.e2e.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/index/cursors-bind-query-and-corpus.spec.ts`](../packages/core/workspace-features/src/knowledge-query/index/cursors-bind-query-and-corpus.spec.ts)

##### Conditional retrieval detects source changes

- Requirement: `cli/knowledge/concepts/get/rejects-changed-revision`
- Owner: `workspace-features`
- Statement: When a caller supplies a previously observed content revision for Knowledge retrieval, AXM shall return the concept only if its current source revision matches and otherwise report a revision conflict with the current revision.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `apps/cli-e2e/src/knowledge.e2e.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/get/rejects-changed-revision.spec.ts`](../packages/core/workspace-features/src/knowledge-query/get/rejects-changed-revision.spec.ts)

##### Query evidence respects requested bounds

- Requirement: `cli/knowledge/concepts/query/bounds-concept-evidence`
- Owner: `workspace-features`
- Statement: When a Knowledge query matches a concept through several fields or passages, AXM shall return one concept result with matching-field and source-location evidence within the caller-selected passage-count and passage-length bounds.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/index/bounds-concept-evidence.spec.ts`](../packages/core/workspace-features/src/knowledge-query/index/bounds-concept-evidence.spec.ts)

##### Query filters jointly select matching concepts

- Requirement: `cli/knowledge/concepts/query/combines-typed-filters`
- Owner: `workspace-features`
- Statement: When a Knowledge query supplies text, field, property, metadata, lifecycle, tag, or bundle filters, AXM shall return only concepts satisfying every supplied filter with the selected operator.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`, `apps/cli/src/root/knowledge/concepts/query.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/query/combines-typed-filters.spec.ts`](../packages/core/workspace-features/src/knowledge-query/query/combines-typed-filters.spec.ts)

##### Enumeration selects ordinary current concepts by default

- Requirement: `cli/knowledge/concepts/query/enumerates-selected-document-kinds`
- Owner: `workspace-features`
- Statement: When a Knowledge query has no text expression, AXM shall enumerate nondeprecated ordinary concepts in stable bundle and concept order unless the caller explicitly selects another document kind or lifecycle status.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/index/enumerates-selected-document-kinds.spec.ts`](../packages/core/workspace-features/src/knowledge-query/index/enumerates-selected-document-kinds.spec.ts)

##### Search matches the requested lexical expression

- Requirement: `cli/knowledge/concepts/query/matches-lexical-query`
- Owner: `workspace-features`
- Statement: When searching installed Knowledge, AXM shall match all normalized whole-token terms across searchable fields, contiguous phrases within one field, and exact literals within one field.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `apps/cli-e2e/src/knowledge.e2e.test.ts`
- Supersedes: `cli/knowledge/concepts/search/matches-lexical-query`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/index/matches-lexical-query.spec.ts`](../packages/core/workspace-features/src/knowledge-query/index/matches-lexical-query.spec.ts)

##### Invalid query filters fail validation

- Requirement: `cli/knowledge/concepts/query/rejects-invalid-filters`
- Owner: `workspace-features`
- Statement: When a Knowledge query contains an unknown field, malformed property pointer, unsupported operator, or empty filter value, AXM shall reject the query as a validation failure.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `apps/cli/src/root/knowledge/concepts/query.ts`
- Source: [`packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-filters.spec.ts`](../packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-filters.spec.ts)

##### Invalid search expressions fail validation

- Requirement: `cli/knowledge/concepts/query/rejects-invalid-query`
- Owner: `workspace-features`
- Statement: When a Knowledge search expression is empty, has no searchable tokens, or contains an invalid phrase or literal, AXM shall reject it as a validation failure.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `apps/cli-e2e/src/knowledge.e2e.test.ts`
- Supersedes: `cli/knowledge/concepts/search/rejects-invalid-query`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-query.spec.ts`](../packages/core/workspace-features/src/knowledge-query/query/rejects-invalid-query.spec.ts)

##### Discovery reads only enabled bundles in the selected workspace

- Requirement: `cli/knowledge/concepts/reads-only-enabled-selected-corpus`
- Owner: `workspace-features`
- Statement: When discovering Knowledge, AXM shall read the enabled bundles in the selected workspace regardless of instruction-entry visibility and reflect current source content without changing workspace state.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example, decision-table
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-kernel/src/projection/knowledge/installed-bundles.ts`, `apps/cli-e2e/src/knowledge.e2e.test.ts`
- Limitation: This evidence observes the selection rule in a project workspace only. Which workspace a scope argument routes to, and that the unselected scope is neither read into the corpus nor written, are not observed here. Retires when: A user-scope Knowledge discovery example exists in apps/cli-e2e/src/knowledge.e2e.test.ts, or cli/installed-state-stays-in-selected-scope is revised to name Knowledge discovery reads.
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/corpus/reads-only-enabled-selected-corpus.spec.ts`](../packages/core/workspace-features/src/knowledge-query/corpus/reads-only-enabled-selected-corpus.spec.ts)

##### Discovery refuses an unstable source view

- Requirement: `cli/knowledge/concepts/refuses-changing-corpus`
- Owner: `workspace-features`
- Statement: When Knowledge source bytes continue changing during capture, AXM shall report a corpus-changing conflict instead of returning results from an inconsistent source view.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `packages/core/workspace-features/src/knowledge-query/knowledge-capture.test.ts`, `packages/core/workspace-features/src/knowledge-query/knowledge-revision.test.ts`, `packages/core/workspace-features/src/knowledge-query/corpus/installed-corpus.ts`
- Source: [`packages/core/workspace-features/src/knowledge-query/corpus/refuses-changing-corpus.spec.ts`](../packages/core/workspace-features/src/knowledge-query/corpus/refuses-changing-corpus.spec.ts)

##### Related concepts follow authored links with evidence

- Requirement: `cli/knowledge/concepts/related/traverses-authored-links`
- Owner: `workspace-features`
- Statement: When exploring related Knowledge concepts, AXM shall return outgoing links and backlinks within the requested depth with authored-link evidence, suppressing the starting concept, repeated visits, and index backlinks unless requested.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/knowledge-graph.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/graph/traverses-authored-links.spec.ts`](../packages/core/workspace-features/src/knowledge-query/graph/traverses-authored-links.spec.ts)

##### Human discovery output preserves text without terminal control

- Requirement: `cli/knowledge/concepts/renders-authored-text-safely`
- Owner: `cli`
- Statement: When rendering bundle-authored Knowledge text for a person, AXM shall preserve ordinary text and line structure while displaying terminal-control and bidirectional-control characters as inert escapes. Related results shall retain their concept references at narrow widths. Paged queries shall report the visible and total counts and offer the next page with the same criteria in verbose output.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/knowledge/concepts/terminal-text.ts`, `apps/cli/src/root/knowledge/concepts/terminal-text.test.ts`
- Source: [`apps/cli/src/root/knowledge/concepts/renders-authored-text-safely.spec.ts`](../apps/cli/src/root/knowledge/concepts/renders-authored-text-safely.spec.ts)

##### Exact retrieval does not substitute another concept

- Requirement: `cli/knowledge/concepts/reports-unavailable-exact-references`
- Owner: `workspace-features`
- Statement: When an exact Knowledge reference is absent from the selected corpus, AXM shall report not found without substituting a similarly named concept.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/src/root/knowledge/concepts/get.ts`, `apps/cli/src/root/knowledge/concepts/resolve.ts`, `apps/cli/src/root/knowledge/concepts/related.ts`
- Source: [`packages/core/workspace-features/src/knowledge-query/index/reports-unavailable-exact-references.spec.ts`](../packages/core/workspace-features/src/knowledge-query/index/reports-unavailable-exact-references.spec.ts)

##### Fuzzy resolution requires opt-in and exposes ambiguity

- Requirement: `cli/knowledge/concepts/resolve/requires-explicit-fuzzy-resolution`
- Owner: `workspace-features`
- Statement: When resolving text that is not an exact Knowledge reference, AXM shall require explicit fuzzy resolution and return at most ten deterministic candidates without choosing among ambiguous matches.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/knowledge-graph.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/graph/requires-explicit-fuzzy-resolution.spec.ts`](../packages/core/workspace-features/src/knowledge-query/graph/requires-explicit-fuzzy-resolution.spec.ts)

##### Exact concept references resolve to installed identity

- Requirement: `cli/knowledge/concepts/resolve/resolves-exact-reference`
- Owner: `workspace-features`
- Statement: When given a compact or canonical HTTPS reference to an installed Knowledge concept, AXM shall resolve the exact concept to its installed bundle version and source revision.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/knowledge-graph.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/graph/resolves-exact-reference.spec.ts`](../packages/core/workspace-features/src/knowledge-query/graph/resolves-exact-reference.spec.ts)

##### A path-style reference to an installed concept suggests its compact form

- Requirement: `cli/knowledge/concepts/suggests-compact-form-for-path-references`
- Owner: `workspace-features`
- Statement: When a concept reference writes its concept ID as a path after the bundle identity and that concept is installed, AXM shall still report not found and shall suggest the same identity in its compact # form.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge resolution discovers and reads authored documents from a native temporary workspace; the suggestion depends on the installed corpus, not on the reference's syntax alone.
- Methods: example
- Derived from: `apps/cli/src/root/knowledge/concepts/resolve.ts`
- Source: [`packages/core/workspace-features/src/knowledge-query/index/suggests-compact-form-for-path-references.spec.ts`](../packages/core/workspace-features/src/knowledge-query/index/suggests-compact-form-for-path-references.spec.ts)

##### Knowledge lint reports source findings without changing content

- Requirement: `cli/knowledge/lint/reports-validation-without-mutation`
- Owner: `workspace-features`
- Statement: When validating installed or explicitly selected authored Knowledge, AXM shall report source-located findings that each name the rule set they check without changing workspace content, returning failure for errors and success for warnings alone. Omitted selection shall validate all installed bundles; an installed name shall select only that bundle, while an authored --path shall select that directory.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/src/root/knowledge/json-output.test.ts`, `apps/cli-e2e/src/knowledge.e2e.test.ts`, `cli/lint/catalog-is-complete`, `knowledge/inspection/diagnostics-name-their-rule-set`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/lint/reports-validation-without-mutation.spec.ts`](../packages/core/workspace-features/src/knowledge-query/lint/reports-validation-without-mutation.spec.ts)

##### Knowledge list explains instruction entry inclusion

- Requirement: `cli/knowledge/list/explains-instruction-entry-inclusion`
- Owner: `workspace-features`
- Statement: When listing an installed or explicitly disabled Knowledge bundle, AXM shall report whether its entry is included in agent instructions and the effective reason for that decision, distinguishing a workspace that never chose whether to manage instruction files from one that disabled them.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `packages/core/workspace-features/src/inspection/inventory-document.ts`, `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-kernel/src/projection/knowledge/instruction-entry.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/inspection/knowledge/explains-instruction-entry-inclusion.spec.ts`](../packages/core/workspace-features/src/inspection/knowledge/explains-instruction-entry-inclusion.spec.ts)

##### Knowledge inventory counts every inspected document from current source

- Requirement: `cli/knowledge/list/reports-bundle-inspection`
- Owner: `workspace-features`
- Statement: When inspecting Knowledge bundles with show --all, AXM shall count every inspected document in the bundle, including its reserved index, and shall re-inspect current source on each invocation so concept and diagnostic counts follow repairs.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `packages/core/workspace-features/src/inspection/inventory-document.ts`, `apps/cli-e2e/src/knowledge.e2e.test.ts`
- Source: [`packages/core/workspace-features/src/inspection/knowledge/reports-bundle-inspection.spec.ts`](../packages/core/workspace-features/src/inspection/knowledge/reports-bundle-inspection.spec.ts)

##### Help and version flags do not make unknown commands valid

- Requirement: `cli/unknown-commands-remain-usage-errors`
- Owner: `cli`
- Statement: An invocation containing an unknown root or nested command, including a retired command, shall fail with usage exit code 2 and contextual command recovery in human and JSON output, even when help or version is requested. Help for a supported command shall remain available without its required operands.
- Class: functional
- Role: experience
- Product goals: `knowledge-access`
- Boundary: memory; selection: per-change
- Boundary rationale: The real command grammar and error classification are checked in process; built CLI exits and output channels are bound at apps/cli-e2e/src/unknown-command-help.e2e.test.ts.
- Methods: example
- Additional evidence: binary via [`apps/cli-e2e/src/binary-smoke.e2e.test.ts`](../apps/cli-e2e/src/binary-smoke.e2e.test.ts) — Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.
- Additional evidence: process via [`apps/cli-e2e/src/unknown-command-help.e2e.test.ts`](../apps/cli-e2e/src/unknown-command-help.e2e.test.ts) — A built CLI invocation verifies the process exit code and human and JSON output channels.
- Source: [`apps/cli/src/unknown-commands-remain-usage-errors.spec.ts`](../apps/cli/src/unknown-commands-remain-usage-errors.spec.ts)

#### Constraints

##### No command is reachable through an alias route

- Requirement: `cli/commands-have-no-alias-routes`
- Owner: `cli`
- Statement: Before public launch, no supported command shall be reachable through an alias route; each command shall answer to exactly one invocation path.
- Class: constraint
- Role: experience
- Product goals: `knowledge-access`
- Boundary: memory; selection: per-change
- Methods: model
- Derived from: `cli/command-help-is-complete-and-alias-free`
- Supersedes: `cli/command-help-is-complete-and-alias-free`
- Open questions: The alias prohibition is phrased as a pre-launch condition in its scenario; whether alias routes stay prohibited after public launch is unresolved.
- Limitation: The evidence establishes the pre-launch command surface only; it cannot establish whether alias routes remain prohibited after public launch. Retires when: Public launch, when the alias-route policy is decided and this specification is revised or retired.
- Source: [`apps/cli/src/commands-have-no-alias-routes.spec.ts`](../apps/cli/src/commands-have-no-alias-routes.spec.ts)

#### Human factors

##### Git hook guidance connects branch changes and staged commits to the appropriate AXM check

- Requirement: `cli/help/git-hook-workflows`
- Owner: `cli-e2e`
- Statement: Project users shall be able to discover and use bundled Git hook recipes to check the staged commit and check or reconcile the current checkout after branch changes, preserving local edits and surfacing planning failures separately from actionable drift.
- Class: human-factors
- Role: experience
- Product goals: `knowledge-access`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: Git runs hooks extracted from the compiled CLI help in a disposable two-branch project. The index, workspace lock, visible instructions, diagnostics, and exit status expose the effects.
- Methods: example
- Assumptions: Git and a POSIX shell are available to the consumer.
- Source: [`apps/cli-e2e/src/git-hook-guidance.spec.ts`](../apps/cli-e2e/src/git-hook-guidance.spec.ts)

### Goal: machine-automation

Machine consumers can drive AgentXM surfaces non-interactively with complete, schema-backed results separated from diagnostics.

#### Functional

##### Local checks assess exactly the requested categories

- Requirement: `cli/check/selects-explicit-assessments`
- Owner: `workspace-features`
- Statement: A local check shall request compatibility, ownership, lint and convergence by default, accept an explicit nonempty subset of those categories, reject unknown or empty categories, and share duplicate category work without adding unrequested assessments.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The assessment selector is evaluated directly; CLI parsing, workspace observations and actual assessment execution require separate boundary evidence.
- Methods: example
- Source: [`packages/core/workspace-features/src/inspection/check/selects-explicit-assessments.spec.ts`](../packages/core/workspace-features/src/inspection/check/selects-explicit-assessments.spec.ts)

##### Check success requires complete evidence for the selected assessments

- Requirement: `cli/check/verdict-requires-complete-selected-evidence`
- Owner: `workspace-features`
- Statement: A local check shall succeed only when every explicit request resolves and every requested applicable assessment has complete evidence with no required attention or error finding, treating warnings as failure only under strict mode and excluding unrequested assessments from the verdict.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The command verdict is evaluated from explicit owner evidence; filesystem freshness, assessment correctness and process exit need separate execution bindings.
- Methods: example
- Source: [`packages/core/workspace-features/src/inspection/check/verdict-requires-complete-selected-evidence.spec.ts`](../packages/core/workspace-features/src/inspection/check/verdict-requires-complete-selected-evidence.spec.ts)

##### Explicit token sources take precedence over saved sessions

- Requirement: `cli/credentials-follow-explicit-source-precedence`
- Owner: `registry-access`
- Statement: For commands using the settings-selected default Registry, AXM shall use a nonempty AXM_TOKEN before AXM_TOKEN_FILE, a valid token file before a GitHub Actions identity exchanged for a workload token, and that identity before saved Registry credentials, refusing an unreadable or empty selected token file instead of silently using another source; a Registry selected in place of the default shall use only its own saved credentials. A GitHub Actions identity is offered when both ACTIONS_ID_TOKEN_REQUEST_URL and ACTIONS_ID_TOKEN_REQUEST_TOKEN are nonempty and AXM_TRUSTED_PUBLISHING is neither 0 nor false.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production credential selection reads real token files under temporary directories; controlled environment, workload and saved-session ports establish precedence without host credentials.
- Methods: example
- Derived from: `packages/supporting/registry-access/src/credentials/token-resolution.ts`, `apps/cli/help/topics/environment.md`
- Additional evidence: process via [`apps/cli-e2e/src/auth.e2e.test.ts`](../apps/cli-e2e/src/auth.e2e.test.ts) — This Vitest entrypoint executes the imported cli-commands/auth/token/token.e2e.ts scenarios through real CLI processes. They observe raw/JSON token stdout. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.
- Source: [`packages/supporting/registry-access/src/credentials/credentials-follow-explicit-source-precedence.spec.ts`](../packages/supporting/registry-access/src/credentials/credentials-follow-explicit-source-precedence.spec.ts)

##### Only Registry work and authentication require credentials

- Requirement: `cli/credentials/access-follows-work`
- Owner: `registry-access`
- Statement: AXM shall leave stored sessions and workload exchange untouched during local operations, release checks and recovery suggestions, using only the credential evidence already obtained for the relevant Registry when offering sign-in guidance.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The live authorization service observes per-origin evidence over a recording credential store. Compiled commands bind separate evidence for local operations.
- Methods: example
- Derived from: `cli/reads-carry-the-invocations-credential`
- Additional evidence: binary via [`apps/cli-e2e/src/binary-local-tracing.e2e.test.ts`](../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts) — Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.
- Source: [`packages/supporting/registry-access/src/adapters/credential-access-follows-work.spec.ts`](../packages/supporting/registry-access/src/adapters/credential-access-follows-work.spec.ts)

##### Environments without session storage require explicit tokens

- Requirement: `cli/disabled-credential-persistence-requires-explicit-token`
- Owner: `registry-access`
- Statement: When persisted credentials are disabled, AXM shall refuse sign-in and saved-session authentication with the explicit-token policy failure while allowing commands to use an explicitly supplied environment token or the workload token a GitHub Actions identity is exchanged for.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/credentials/credential-store.ts`
- Limitation: The refusal is the typed explicit-token policy failure; that the boundary renders it as `auth_required` naming AXM_TOKEN_FILE is a rendering decision this capability cannot observe, witnessed by apps/cli/src/feature-errors.test.ts. Retires when: An apps/cli specification owns the rendered explicit-token guidance, or the guidance becomes a carried field of the typed failure.
- Source: [`packages/supporting/registry-access/src/credentials/disabled-credential-persistence-requires-explicit-token.spec.ts`](../packages/supporting/registry-access/src/credentials/disabled-credential-persistence-requires-explicit-token.spec.ts)

##### Command groups expose their leaves without executing an operation

- Requirement: `cli/groups-show-help-without-executing`
- Owner: `cli`
- Statement: Invoking the token or instructions group without a subcommand shall show group help without reading credentials, inspecting workspace state, or executing a mutation. Token inspection shall belong to token show, and instruction-file inspection shall belong to instructions status. Group examples shall name a leaf.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Source: [`apps/cli/src/root/shared/groups-show-help-without-executing.spec.ts`](../apps/cli/src/root/shared/groups-show-help-without-executing.spec.ts)

##### Interruption recovery preserves the classified invocation

- Requirement: `cli/interruption-recovery-preserves-invocation`
- Owner: `cli`
- Statement: AXM shall offer the original command after an interruption during acquisition for an apply, advise checking the workspace before retrying when settlement is unknown, preserve the classified invocation's arguments and scope in every interruption recovery, and omit the command whenever any argument cannot be safely rendered.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The production lifecycle and plan-invocation helpers run under interruption with a recorded journal and screen; the journal models already-started work, not actual package installation.
- Methods: example
- Source: [`apps/cli/src/interruption-recovery-preserves-invocation.spec.ts`](../apps/cli/src/interruption-recovery-preserves-invocation.spec.ts)

##### Device sign-in can start and finish in one bounded invocation

- Requirement: `cli/login/device-sign-in-waits-in-one-invocation`
- Owner: `registry-access`
- Statement: Human-text device sign-in shall wait for approval even without prompt permission; when sign-in requests a wait of N seconds, AXM shall use device-code sign-in whether or not it was named, start or reuse the selected Registry's device authorization, wait no longer than N seconds or the code's remaining lifetime, save approved credentials before reporting one final result, leave a still-valid authorization resumable when the bound elapses, and shall not open a browser or copy the code in unattended mode.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/login.ts`, `packages/supporting/registry-access/src/authentication/device-login.ts`
- Additional evidence: process via [`apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts`](../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts) — Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts) — The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.
- Source: [`packages/supporting/registry-access/src/authentication/device-sign-in-waits-in-one-invocation.spec.ts`](../packages/supporting/registry-access/src/authentication/device-sign-in-waits-in-one-invocation.spec.ts)

##### A wait that ends without approval leaves sign-in resumable

- Requirement: `cli/login/ended-wait-preserves-authorization`
- Owner: `registry-access`
- Statement: When a device sign-in wait ends before authorization completes — because the requested timeout elapsed or because a person stopped waiting — AXM shall report pending human approval with resume instructions and preserve the pending authorization and existing credentials.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Source: [`packages/supporting/registry-access/src/authentication/ended-wait-preserves-authorization.spec.ts`](../packages/supporting/registry-access/src/authentication/ended-wait-preserves-authorization.spec.ts)

##### Login preapproval starts a new sign-in over a valid session in every mode

- Requirement: `cli/login/preapproval-requests-new-sign-in`
- Owner: `registry-access`
- Statement: When a valid registry session already exists, login with preapproval shall start a new sign-in without asking in interactive, machine-output, and non-interactive modes, while login without preapproval shall keep the session and report the kept account in modes that cannot ask and shall ask before replacing it in a mode that can.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/login.ts`
- Limitation: The kept-session outcome carries the Registry host and handle a caller renders; that the rendered guidance names the preapproval command (`axm login --yes`) is a boundary rendering decision this capability cannot observe. Retires when: An apps/cli specification owns the already-signed-in rendering for login, or the rendered suggestion set becomes observable from this capability.
- Source: [`packages/supporting/registry-access/src/authentication/preapproval-requests-new-sign-in.spec.ts`](../packages/supporting/registry-access/src/authentication/preapproval-requests-new-sign-in.spec.ts)

##### Sign-in rejects inconsistent flow options

- Requirement: `cli/login/rejects-inconsistent-flow-options`
- Owner: `cli`
- Statement: When sign-in options request a restart without device-code sign-in or a wait bound that is not a positive number of seconds, AXM shall report usage failure before changing credentials or pending authorization, and shall document the single-invocation bounded device sign-in wait.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/auth/login.ts`
- Source: [`apps/cli/src/root/auth/rejects-inconsistent-flow-options.spec.ts`](../apps/cli/src/root/auth/rejects-inconsistent-flow-options.spec.ts)

##### Sign-in resumes only its Registry authorization

- Requirement: `cli/login/resume-requires-matching-pending-authorization`
- Owner: `registry-access`
- Statement: When a device sign-in wait finds a pending authorization that belongs to another Registry, AXM shall report the mismatch without polling, replacing that authorization, or changing saved credentials.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Source: [`packages/supporting/registry-access/src/authentication/resume-requires-matching-pending-authorization.spec.ts`](../packages/supporting/registry-access/src/authentication/resume-requires-matching-pending-authorization.spec.ts)

##### Approved device sign-in establishes the selected Registry session

- Requirement: `cli/login/resumes-approved-authorization`
- Owner: `registry-access`
- Statement: When a pending device authorization is approved, a bounded device sign-in wait (login --wait-for-human) shall save the issued credentials for its Registry, clear the pending authorization, and make that session available to subsequent commands.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Additional evidence: process via [`apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts`](../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts) — Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.
- Source: [`packages/supporting/registry-access/src/authentication/resumes-approved-authorization.spec.ts`](../packages/supporting/registry-access/src/authentication/resumes-approved-authorization.spec.ts)

##### Sign-in retains an issued session when identity lookup is unavailable

- Requirement: `cli/login/retains-issued-session-when-identity-unavailable`
- Owner: `registry-access`
- Statement: When device authorization issues a session but identity lookup is temporarily unavailable, AXM shall retain the usable session without presenting an unverified identity, allowing later identity inspection to report the canonical Registry account.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Source: [`packages/supporting/registry-access/src/authentication/retains-issued-session-when-identity-unavailable.spec.ts`](../packages/supporting/registry-access/src/authentication/retains-issued-session-when-identity-unavailable.spec.ts)

##### Repeated sign-in preserves pending authorization

- Requirement: `cli/login/reuses-pending-authorization`
- Owner: `registry-access`
- Statement: When a device authorization is unexpired, AXM shall reuse it for the same Registry, refuse a request for a different Registry without changing it, and replace it only when restart is explicitly requested.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts) — The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.
- Source: [`packages/supporting/registry-access/src/authentication/reuses-pending-authorization.spec.ts`](../packages/supporting/registry-access/src/authentication/reuses-pending-authorization.spec.ts)

##### Login settles and drains progress before delivering its terminal result

- Requirement: `cli/login/settles-before-terminal-result`
- Owner: `cli`
- Statement: For retained sessions, successful approval, pending initiation, elapsed or stopped waits, and terminal authorization failures, login shall settle its operation and drain its progress before invoking its single terminal result writer.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/auth/login.ts`, `apps/cli/src/operation-lifecycle.ts`
- Assumptions: The Output service records writer invocation; independent OS pipe scheduling is not an ordering assertion.
- Source: [`apps/cli/src/root/auth/login-settles-before-result.spec.ts`](../apps/cli/src/root/auth/login-settles-before-result.spec.ts)

##### Unattended device sign-in returns the human action

- Requirement: `cli/login/starts-resumable-device-sign-in`
- Owner: `registry-access`
- Statement: When sign-in requests machine output or explicit unattended initiation without a wait bound, AXM shall retain the pending authorization and return its verification URL, user code, expiry, and resume command selecting the same Registry without waiting for approval or opening a browser, with the CLI reporting apply/pending-human, ok false, and exit 13 while preserving the handoff. A pending sign-in for another Registry shall preserve that request and offer a recovery selecting its Registry through --registry.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Assumptions: Application and process execution bindings establish the pending-human envelope and exit; these service-port examples establish retained state and handoff content.
- Additional evidence: process via [`apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts`](../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts) — Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.
- Source: [`packages/supporting/registry-access/src/authentication/starts-resumable-device-sign-in.spec.ts`](../packages/supporting/registry-access/src/authentication/starts-resumable-device-sign-in.spec.ts)

##### Denied and expired sign-ins leave saved sessions unchanged

- Requirement: `cli/login/terminal-authorization-failures-preserve-credentials`
- Owner: `registry-access`
- Statement: When a pending device authorization is denied or expires, including expiry reached before a requested wait bound, a device sign-in wait shall report the corresponding failure, remove that pending authorization, and leave saved credentials unchanged.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/device-login.ts`
- Additional evidence: process via [`apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts`](../apps/cli-e2e/src/cli-commands/auth/login/login.e2e.test.ts) — Exercises persisted device authorization and credential storage across separate CLI processes against a controlled HTTP Registry.
- Source: [`packages/supporting/registry-access/src/authentication/terminal-authorization-failures-preserve-credentials.spec.ts`](../packages/supporting/registry-access/src/authentication/terminal-authorization-failures-preserve-credentials.spec.ts)

##### Sign-out removes only the selected Registry session

- Requirement: `cli/logout/erases-selected-registry-credentials`
- Owner: `registry-access`
- Statement: When logout finds saved credentials, AXM shall remove the session saved for the selected Registry's origin, whichever equivalent spelling selected it, even if remote revocation fails, leaving every other origin's credentials available.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/logout.ts`, `cli/credentials-stay-with-their-registry`
- Source: [`packages/supporting/registry-access/src/credentials/erases-selected-registry-credentials.spec.ts`](../packages/supporting/registry-access/src/credentials/erases-selected-registry-credentials.spec.ts)

##### Recovery commands preserve classified arguments when applying workspace scope

- Requirement: `cli/recovery-commands-preserve-classified-arguments`
- Owner: `cli`
- Statement: AXM shall preserve an explicit execution directory and apply workspace scope to classified recovery invocations without reinterpreting positional text, preserve an explicit scope, omit commands containing protected or unclassified values, and leave opaque external commands unchanged.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The production scope projection reads the registered CLI tree and renders classified invocation data without executing a subprocess.
- Methods: example
- Source: [`apps/cli/src/root/shared/scoped-command.spec.ts`](../apps/cli/src/root/shared/scoped-command.spec.ts)

##### Token listing reports Registry inventory and completeness

- Requirement: `cli/token/list/reports-token-inventory`
- Owner: `cli`
- Statement: When token list succeeds, AXM shall report Registry token metadata, each token's permission level and allowlist in the public token vocabulary, and pagination state without token secrets or the Registry's internal permission model, request exactly one selected page with a default of 50 tokens, a limit of 1–100 and an optional cursor, offer a runnable human continuation preserving the Registry and limit for an incomplete page, and report every token exactly once when following returned cursors through a stable inventory.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `apps/cli/src/root/auth/token.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-auth-observations.e2e.test.ts) — The disposable session and loopback Registry distinguish a pending authorization, explicit restart, replacing an established credential and the exact page requested.
- Source: [`apps/cli/src/root/auth/token-list-reports-token-inventory.spec.ts`](../apps/cli/src/root/auth/token-list-reports-token-inventory.spec.ts)

##### Token revocation names the selected credential

- Requirement: `cli/token/revoke/revokes-only-selected-token`
- Owner: `registry-access`
- Statement: When token revoke is requested, AXM shall request deletion of the selected token identifier once, without asking the signed-in person for further verification, and report success only after the Registry accepts deletion.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/tokens.ts`
- Source: [`packages/supporting/registry-access/src/authentication/tokens/revoke-revokes-only-selected-token.spec.ts`](../packages/supporting/registry-access/src/authentication/tokens/revoke-revokes-only-selected-token.spec.ts)

##### A GitHub Actions identity becomes one workload token for the default Registry

- Requirement: `cli/trusted-publishing/ci-identity-becomes-one-workload-token`
- Owner: `registry-access`
- Statement: When AXM runs in a GitHub Actions job that offers an ID token and no explicit token is supplied, AXM shall read anonymously until a command needs a credential for the default Registry; shall then request the ID token with that Registry's origin as its audience, refusing a redirect of that request, and exchange it at that Registry's token endpoint for a workload token with an RFC 8693 token-exchange grant; shall present the workload token only to the default Registry origin, for the rest of the invocation, and never exchange the identity for a Registry another selection names; shall exchange at most once per invocation; shall never renew a workload token the Registry rejects; and, when the identity cannot be exchanged, shall refuse as requiring authentication with guidance to grant the job the id-token permission and to register the workflow as a trusted publisher, keeping neither the job's request token nor its identity token in the refusal.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/help/topics/environment.md`, `apps/cli/site-content/docs/quickstart.md`, `cli/credentials-stay-with-their-registry`
- Assumptions: GitHub Actions offers an ID token to a job through ACTIONS_ID_TOKEN_REQUEST_URL and ACTIONS_ID_TOKEN_REQUEST_TOKEN, answering a request carrying the request token as a bearer and an `audience` query parameter with a JSON document whose `value` is the ID token.
- Additional evidence: process via [`apps/cli-e2e/src/trusted-publishing.e2e.test.ts`](../apps/cli-e2e/src/trusted-publishing.e2e.test.ts) — Only a built CLI invoked with a CI job's environment against real HTTP endpoints shows the ID token requested for the Registry audience, one exchange shared by every command layer of the invocation, and the workload token carrying a publish with no stored secret.
- Source: [`packages/supporting/registry-access/src/credentials/ci-identity-becomes-one-workload-token.spec.ts`](../packages/supporting/registry-access/src/credentials/ci-identity-becomes-one-workload-token.spec.ts)

##### View reports archival and the effective lifecycle state

- Requirement: `cli/view/reports-archival-and-effective-lifecycle-state`
- Owner: `workspace-features`
- Statement: When viewing an archived extension, AXM shall report its archival timestamp and optional message, retain independent deprecation guidance, and identify archived as the effective lifecycle state in human and machine-readable data.
- Class: functional
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/view/view.ts`, `packages/core/workspace-features/src/inspection/view/view-extension.ts`
- Source: [`packages/core/workspace-features/src/inspection/view/reports-archival-and-effective-lifecycle-state.spec.ts`](../packages/core/workspace-features/src/inspection/view/reports-archival-and-effective-lifecycle-state.spec.ts)

#### Quality

##### Complete ordinary results fit bounded reference profiles

- Requirement: `cli/output/reference-size-budgets`
- Owner: `cli`
- Statement: Without truncating result facts, AXM shall keep the fixed representation profiles for one ownership answer within 16 KiB, thirty ownership answers within 128 KiB, thirty inventory entries within 64 KiB, fifty restoration units within 256 KiB, three publication candidates and one hundred paths within 64 KiB, and human schema outlines and field explanations within 8 KiB and 4 KiB respectively.
- Class: quality (performance)
- Role: experience
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: benchmark, contract
- Derived from: `workspace/native-documents/share-complete-evidence`
- Assumptions: The fixed fixtures use two native locations and forty declared readers per subject, up to three retention reasons, names below forty characters and paths below one hundred sixty characters.; This memory boundary measures real encoder and Output output for declared representation fixtures; producer correctness, built-process behavior, before/after timing and agent task outcomes have separate evidence.; Complete authored content, full schemas, arbitrary explicit selections and exact archive paths are not runtime truncation limits.
- Source: [`apps/cli/src/output-reference-budgets.spec.ts`](../apps/cli/src/output-reference-budgets.spec.ts)

### Goal: platform-reach

AXM works on every supported operating system, runtime, shell, and filesystem.

#### Functional

##### Interactive sign-in chooses the device code where no browser can open

- Requirement: `cli/login/chooses-device-code-where-no-browser-can-open`
- Owner: `registry-access`
- Statement: When interactive sign-in names no flow and no unexpired device authorization is pending for the selected Registry, AXM shall choose device-code sign-in and say why over SSH without a display, in CI, in Codespaces, and on Linux other than WSL when none of DISPLAY, WAYLAND_DISPLAY, or BROWSER is set, and shall otherwise choose browser sign-in even when no terminal prompt is available; a BROWSER setting shall not make an SSH session without a display choose browser sign-in.
- Class: functional
- Role: experience
- Product goals: `platform-reach`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/login-strategy.ts`, `packages/supporting/registry-access/src/authentication/login.ts`
- Assumptions: The host operating system and WSL are read from the running process and /proc/version; the examples supply those facts directly to the selection.
- Source: [`packages/supporting/registry-access/src/authentication/chooses-device-code-where-no-browser-can-open.spec.ts`](../packages/supporting/registry-access/src/authentication/chooses-device-code-where-no-browser-can-open.spec.ts)

#### Quality

##### Installation channels deliver one verified executable per version and target

- Requirement: `system/installability/channels-share-the-verified-executable`
- Owner: `axm`
- Statement: For each supported release target the native installers, Homebrew where supported and the exact-version optional package selected by axm.sh shall deliver the same verified executable bytes, with the npm launcher preserving process input, output and termination and refusing unsupported or incomplete installations before running AXM.
- Class: quality (installability)
- Role: experience
- Product goals: `platform-reach`, `trustworthy-distribution`
- Boundary: repository; selection: per-change
- Boundary rationale: The package selectors, dependency ordering and producer records are checked against the declared release inventory. Bound binary and installed executions verify process behavior and installed digests.
- Methods: contract, example
- Derived from: `system/installability/product-installs-through-supported-channels`
- Additional evidence: binary via [`apps/cli-e2e/src/binary-launcher.e2e.test.ts`](../apps/cli-e2e/src/binary-launcher.e2e.test.ts) — The compiled platform artifact runs through the built launcher in an isolated package layout. A controlled process independently observes argument, input and interruption behavior.
- Additional evidence: installed via [`apps/cli-e2e/src/install-verification.e2e.test.ts`](../apps/cli-e2e/src/install-verification.e2e.test.ts) — Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.
- Source: [`scripts/channels-share-the-verified-executable.spec.ts`](../scripts/channels-share-the-verified-executable.spec.ts)

##### Native installers retry failed release downloads

- Requirement: `system/installability/native-installers-retry-release-downloads`
- Owner: `cli-e2e`
- Statement: When a release asset download fails transiently, the shell and PowerShell installers shall retry a bounded number of times and complete installation from a later checksum-valid response without a user restart.
- Class: quality (installability)
- Role: experience
- Product goals: `platform-reach`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The actual shell installer requests an artifact and its checksum from a fixture that first returns server errors and then valid bytes; filesystem readback establishes whether installation completed.
- Methods: example
- Supersedes: `system/installability/posix-installer-retries-release-downloads`
- Limitation: The fixture exercises the curl-backed installer on macOS/Linux; the wget fallback shares the shell retry loop but is not separately run. Retires when: Exercise the wget fallback with the same controlled response sequence.
- Limitation: The examples in this file run only the shell installer. PowerShell installer evidence comes from the bound Windows end-to-end file, which the hosted Windows lane runs under Windows PowerShell 5.1 and PowerShell 7 through a completed installation; verification on macOS or Linux does not execute it. Retires when: Run the PowerShell installer examples on every host that verifies this requirement.
- Additional evidence: process via [`apps/cli-e2e/src/windows/installer-downloads.windows.e2e.test.ts`](../apps/cli-e2e/src/windows/installer-downloads.windows.e2e.test.ts) — Windows PowerShell and PowerShell 7 each run the actual installer file on a Windows host against a local release server that answers server errors, a malformed manifest, or a CRLF manifest; exit status, the printed diagnostic, request counts, and readback of the install directory establish the outcome. The served artifact is a native executable that answers only --version, so product startup remains in the installed-product lane.
- Source: [`apps/cli-e2e/src/installers/native-installers-retry-release-downloads.spec.ts`](../apps/cli-e2e/src/installers/native-installers-retry-release-downloads.spec.ts)

##### AXM installs through its supported channels with integrity verification

- Requirement: `system/installability/product-installs-through-supported-channels`
- Owner: `cli-e2e`
- Statement: AXM shall install through its supported bash, PowerShell, and cmd installers, each verifying artifact integrity by checksum.
- Class: quality (installability)
- Role: experience
- Product goals: `platform-reach`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: Primary examples execute the actual shell installer with matching and mismatching download bytes. Bound installed-product evidence executes every supported installer shell with real AXM, including checksum rejection on Windows.
- Methods: example
- Open questions: Must a direct native installer preserve an existing working executable when download verification fails? Existing process observations support that behavior, but this installation requirement only states installation with checksum verification; cli/upgrade/verifies-download-before-replacement separately owns the CLI upgrade promise.
- Limitation: Primary examples use a version-answering fixture on macOS/Linux, proving installer acceptance and refusal without claiming AXM functionality. Real AXM startup and PowerShell/cmd behavior require the complementary installed-product matrix. Retires when: Retain successful real AXM installation and checksum rejection evidence for every supported installer shell and platform.
- Additional evidence: installed via [`apps/cli-e2e/src/install-verification.e2e.test.ts`](../apps/cli-e2e/src/install-verification.e2e.test.ts) — Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.
- Source: [`apps/cli-e2e/src/installers/product-installs-through-supported-channels.spec.ts`](../apps/cli-e2e/src/installers/product-installs-through-supported-channels.spec.ts)

#### Human factors

##### Native installers explain how to invoke the installed executable

- Requirement: `system/installability/native-installers-explain-shell-access`
- Owner: `cli-e2e`
- Statement: When PATH does not select the newly installed AXM executable, the native installer shall print commands appropriate to its shell for adding the resolved installation directory to PATH and verifying that executable through its absolute path.
- Class: human-factors
- Role: experience
- Product goals: `platform-reach`
- Boundary: process; selection: per-change
- Boundary rationale: The primary examples execute the actual shell installer and then execute its printed commands against a version-answering fixture; bound installed evidence exercises the commands with real AXM on each supported installer shell.
- Methods: example
- Derived from: `setup.md`, `apps/cli/site-content/docs/quickstart.md`, `apps/cli-e2e/src/install-verification.e2e.test.ts`
- Open questions: Must native installers preserve existing shell profile files and persistent user PATH, leaving those edits to explicit user action? The current profile-preservation witness does not itself establish that obligation.
- Limitation: Primary examples exercise POSIX shell commands with a version-answering fixture, not AXM functionality. PowerShell and cmd command behavior remains in the existing real Windows installed-product matrix. Retires when: Retain successful installed-boundary execution of the printed commands against real AXM for every supported shell.
- Additional evidence: installed via [`apps/cli-e2e/src/install-verification.e2e.test.ts`](../apps/cli-e2e/src/install-verification.e2e.test.ts) — Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.
- Source: [`apps/cli-e2e/src/installers/native-installers-explain-shell-access.spec.ts`](../apps/cli-e2e/src/installers/native-installers-explain-shell-access.spec.ts)

### Goal: privacy-and-consent

Observation of product use stays within the documented data boundary and under the control of the person being observed.

#### Functional

##### Registry management preserves authentication failures without reporting success

- Requirement: `cli/registry-management-preserves-authentication-failures`
- Owner: `workspace-features`
- Statement: When a Registry lifecycle or visibility command receives an authentication rejection, AXM shall preserve the authentication failure, stop the operation without replaying the rejected request, and emit no successful result.
- Class: functional
- Role: experience
- Product goals: `privacy-and-consent`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: decision-table
- Derived from: `AgentXM Registry API 0.1.0`
- Source: [`packages/core/workspace-features/src/publishing/lifecycle/registry-management-preserves-authentication-failures.spec.ts`](../packages/core/workspace-features/src/publishing/lifecycle/registry-management-preserves-authentication-failures.spec.ts)

##### Terminal failure diagnostics remain locally reviewable with telemetry disabled

- Requirement: `system/reliability/failure-diagnostics-can-be-reviewed-and-exported`
- Owner: `cli-e2e`
- Statement: A failed invocation shall expose the same Diagnostic ID in its terminal output and bounded local record independently of remote telemetry consent, and AXM shall export that record only to a new local file after the operator supplies the SHA-256 of the exact content they reviewed, without transmitting local messages, stacks or paths. An existing export destination shall fail with conflict and exit 6, while a review hash mismatch or directory I/O failure shall fail with validation and exit 9. Any remotely eligible source frames shall contain only AXM-owned module names and source-relative locations verified against the reporting build.
- Class: functional
- Role: experience
- Product goals: `privacy-and-consent`, `safe-repetition`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI must retain the failure after its invocation ends, expose its identity through both human and machine output, and admit a separate review and export invocation under the selected user home.
- Methods: example
- Derived from: `system/security/telemetry-consent-and-precedence`, `system/reliability/telemetry-failure-never-alters-outcomes`
- Assumptions: The selected user home is writable and the retained record has not expired or been evicted.
- Source: [`apps/cli-e2e/src/failure-diagnostics-can-be-reviewed-and-exported.spec.ts`](../apps/cli-e2e/src/failure-diagnostics-can-be-reviewed-and-exported.spec.ts)

##### An opted-in invocation reports at most one terminal failure

- Requirement: `system/reliability/telemetry-reports-terminal-failures-once`
- Owner: `cli`
- Statement: After consent is resolved, an opted-in invocation shall report at most one terminal failure, covering bootstrap, configuration, command, and output settlement, and shall report none for success, cancellation, or a recovered failure. A completed lint run with failing findings shall retain the issues category, and a closed output pipe shall cancel delivery with exit 141 and no error report when no command failure has already occurred; other output failures shall retain their safe channel and reason. A reported failure shall use the Diagnostic ID of the locally prepared record and rendered output independently of consent.
- Class: functional
- Role: experience
- Product goals: `privacy-and-consent`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production invocation boundaries read native workspace configuration and settle faults over captured output and HTTP ports; temporary files establish configuration failure and unchanged state.
- Methods: example
- Derived from: `system/security/telemetry-consent-and-precedence`, `system/reliability/telemetry-failure-never-alters-outcomes`
- Source: [`apps/cli/src/cli-runtime/telemetry-reports-terminal-failures-once.spec.ts`](../apps/cli/src/cli-runtime/telemetry-reports-terminal-failures-once.spec.ts)

##### Telemetry defaults on with environment opt-outs

- Requirement: `system/security/telemetry-consent-and-precedence`
- Owner: `cli`
- Statement: Telemetry shall default to usage and errors when AXM_TELEMETRY is absent, honor any nonempty DO_NOT_TRACK or DISABLE_TELEMETRY before AXM_TELEMETRY, accept only the exact AXM_TELEMETRY values 1 or true for usage and errors, errors for errors only, and 0 or false for off, treat empty or unrecognized AXM_TELEMETRY as off, apply the same rules in CI, and read no telemetry control from committed workspace configuration.
- Class: functional
- Role: experience
- Product goals: `privacy-and-consent`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Source: [`apps/cli/src/telemetry/telemetry-consent-and-precedence.spec.ts`](../apps/cli/src/telemetry/telemetry-consent-and-precedence.spec.ts)

##### Telemetry preview shows the payload without sending it

- Requirement: `system/security/telemetry-preview-never-transmits`
- Owner: `cli`
- Statement: When the operator enables telemetry preview, AXM shall write the exact sanitized wire payload it would otherwise send to the diagnostic channel, shall not transmit it, and shall write nothing when telemetry is off.
- Class: functional
- Role: experience
- Product goals: `privacy-and-consent`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `system/security/telemetry-consent-and-precedence`, `system/security/telemetry-payloads-respect-data-boundary`
- Source: [`apps/cli/src/telemetry/telemetry-preview-never-transmits.spec.ts`](../apps/cli/src/telemetry/telemetry-preview-never-transmits.spec.ts)

#### Quality

##### Telemetry collection or delivery failure is invisible to the operation

- Requirement: `system/reliability/telemetry-failure-never-alters-outcomes`
- Owner: `cli`
- Statement: When telemetry collection or delivery fails for any reason, the requested operation shall complete with the outcome it would have had without telemetry, and the failure shall neither fail nor alter that operation.
- Class: quality (reliability)
- Role: experience
- Product goals: `privacy-and-consent`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `system/security/telemetry-failure-never-alters-outcomes`
- Supersedes: `system/security/telemetry-failure-never-alters-outcomes`
- Source: [`apps/cli/src/cli-runtime/telemetry-failure-never-alters-outcomes.spec.ts`](../apps/cli/src/cli-runtime/telemetry-failure-never-alters-outcomes.spec.ts)

### Goal: safe-repetition

Every operation is safe to repeat and safe to interrupt: reruns are no-ops, failures roll back their closure, and surviving authority converges.

#### Functional

##### Adopt preview describes the authorship transition without changing any state

- Requirement: `cli/adopt/preview-is-pure`
- Owner: `workspace-features`
- Statement: When adopt runs in preview mode against a canonical extension the workspace could author, or an undeclared authored extension it could declare in place, it shall report the adoption it would apply with a previewed outcome and shall not move the package, create authored content, realize projections, or change settings or the lockfile.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the adoption use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write — and every move — that could have happened.
- Methods: example
- Source: [`packages/core/workspace-features/src/authoring/adopt/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/adopt/preview-is-pure.spec.ts)

##### Adding an already configured coding agent is a successful no-op

- Requirement: `cli/agents/add/add-is-idempotent`
- Owner: `workspace-features`
- Statement: When a coding agent the workspace already configures is added again, AXM shall report a no-op outcome and shall not change the agent set or that agent's realized outputs.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/agents/membership-changes-realize-affected-outputs`
- Supersedes: `cli/agents/membership-changes-realize-affected-outputs`
- Source: [`packages/core/workspace-features/src/configuration/membership/add-is-idempotent.spec.ts`](../packages/core/workspace-features/src/configuration/membership/add-is-idempotent.spec.ts)

##### Agent add preview describes the new membership without changing any state

- Requirement: `cli/agents/add/preview-is-pure`
- Owner: `workspace-features`
- Statement: When agents add runs in preview mode for a coding agent the workspace does not yet configure, it shall report the membership and realized outputs it would apply with a previewed outcome and shall not change settings, the lockfile, canonical content, or any agent's outputs.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/agents/add/records-membership-and-realizes-outputs`
- Source: [`packages/core/workspace-features/src/configuration/membership/add-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/membership/add-preview-is-pure.spec.ts)

##### Agent remove preview describes the departure without changing any state

- Requirement: `cli/agents/remove/preview-is-pure`
- Owner: `workspace-features`
- Statement: When agents remove runs in preview mode for a configured coding agent, it shall report the membership and owned outputs it would remove with a previewed outcome and shall not change settings, the lockfile, canonical content, or any agent's outputs.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/agents/remove/removes-membership-and-owned-outputs`
- Source: [`packages/core/workspace-features/src/configuration/membership/remove-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/membership/remove-preview-is-pure.spec.ts)

##### Archival uses the observed revision

- Requirement: `cli/archive/archives-at-the-observed-revision`
- Owner: `workspace-features`
- Statement: The archive command shall read the selected extension's archival revision, condition its write on that exact revision, normalize a supplied public message, preserve it on omission, clear it only on explicit clearing, reject setting and clearing together as a usage error before Registry access, and report the Registry's acknowledged transition.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `apps/cli/src/root/lifecycle/command.ts`, `packages/core/workspace-features/src/publishing/lifecycle/archival.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts) — The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.
- Source: [`packages/core/workspace-features/src/publishing/archival/archives-at-the-observed-revision.spec.ts`](../packages/core/workspace-features/src/publishing/archival/archives-at-the-observed-revision.spec.ts)

##### The archive cache reports and enforces its retention limits

- Requirement: `cli/cache/prune/enforces-reported-retention-limits`
- Owner: `registry-client`
- Statement: The archive cache shall report its entry count, byte total, and effective size and age limits, and pruning shall remove expired archives and excess archive storage up to those limits while preserving archives in active use and unrelated files, then report the removed and remaining entry and byte totals.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production cache accounting and pruning observe real archive bytes, timestamps and sparse files in a native temporary cache, including active-entry preservation.
- Methods: example, contract
- Derived from: `packages/supporting/registry-client/src/archive-cache.ts`
- Supersedes: `cli/cache/status/reports-usage-and-effective-limits`
- Open questions: Should removal of the oldest archives first and the exact expiration boundary be product guarantees? The current implementation chooses both; this requirement establishes the externally reported limits without fixing those choices.
- Source: [`packages/supporting/registry-client/src/archive-cache/enforces-reported-retention-limits.spec.ts`](../packages/supporting/registry-client/src/archive-cache/enforces-reported-retention-limits.spec.ts)

##### Cache verification removes corrupt archives and preserves valid content

- Requirement: `cli/cache/verify/removes-only-corrupt-archives`
- Owner: `registry-client`
- Statement: The cache verify command shall compare every cached archive with its recorded integrity, remove entries whose integrity is invalid or mismatched, retain matching entries and unrelated files, and report the checked, valid, and removed counts.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production cache verification reads and removes actual archive bytes in a native temporary cache and preserves unrelated files.
- Methods: example, contract
- Derived from: `packages/supporting/registry-client/src/archive-cache.ts`
- Source: [`packages/supporting/registry-client/src/archive-cache/removes-only-corrupt-archives.spec.ts`](../packages/supporting/registry-client/src/archive-cache/removes-only-corrupt-archives.spec.ts)

##### Concurrent changes to one workspace never interleave

- Requirement: `cli/changes-do-not-interleave`
- Owner: `workspace-kernel`
- Statement: When changes contend for the same workspace, AXM shall prevent one change from applying workspace writes while another is in progress and shall allow a change refused for contention to proceed when retried after the workspace becomes available.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: Separate Node processes overlap while using the published transition and transaction boundaries of @agentxm/workspace-kernel/settlement and @agentxm/workspace-kernel/settlement/live, which is where a change's write window is opened and closed.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/settlement/changes-do-not-interleave.spec.ts`](../packages/core/workspace-kernel/src/settlement/changes-do-not-interleave.spec.ts)

##### Demote preview describes the replacement without performing it

- Requirement: `cli/demote/preview-is-pure`
- Owner: `workspace-features`
- Statement: When demote runs in preview mode, it shall report the replacement it would apply with a previewed outcome naming the demotion unit and the workspace-authority risk it carries, and shall not change settings, the lockfile, authored content, or agent projections; and when the named target is not workspace authored it shall report the conflict and change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/demote/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/demote/preview-is-pure.spec.ts)

##### Deprecation validates reason-specific guidance

- Requirement: `cli/deprecate/rejects-conflicting-or-empty-guidance`
- Owner: `workspace-features`
- Statement: The deprecate command shall reject a field supplied together with its clearing flag before contacting the Registry. After observing current guidance, it shall require a replacement for superseded, prohibit one and require notes for obsolete, allow either field for unmaintained, and require notes for other before attempting a write.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/lifecycle/command.ts`, `apps/cli/src/root/lifecycle/command.test.ts`
- Source: [`packages/core/workspace-features/src/publishing/deprecation/rejects-conflicting-or-empty-guidance.spec.ts`](../packages/core/workspace-features/src/publishing/deprecation/rejects-conflicting-or-empty-guidance.spec.ts)

##### Deprecation edits preserve omitted guidance at the observed revision

- Requirement: `cli/deprecate/updates-guidance-at-the-observed-revision`
- Owner: `workspace-features`
- Statement: The deprecate command shall compose the requested message and replacement edits with the observed guidance, preserve omitted and concealed replacement information, condition the write on the observed revision, and report the Registry's acknowledged transition, carrying the publisher guidance the Registry acknowledged.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `apps/cli/src/root/lifecycle/command.ts`, `apps/cli/src/root/lifecycle/command.test.ts`
- Limitation: Whether a person sees the acknowledged guidance presented as result information rather than as a warning is the application's rendering of this transition, not the transition itself, so it is not observed here. Retires when: The CLI owns evidence, beside its lifecycle renderer, that acknowledged publisher guidance is presented as information and raises no warning.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts) — The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.
- Source: [`packages/core/workspace-features/src/publishing/deprecation/updates-guidance-at-the-observed-revision.spec.ts`](../packages/core/workspace-features/src/publishing/deprecation/updates-guidance-at-the-observed-revision.spec.ts)

##### Disable preview describes the deactivation without changing any state

- Requirement: `cli/disable/preview-is-pure`
- Owner: `workspace-features`
- Statement: Disable shall withdraw existing outputs without requiring ReleaseAgePosture or evaluating release-age policy. When disable runs in preview mode against a workspace entry of any managed type — skill, subagent, MCP connection, rule, hook extension, Knowledge bundle, or Pack — it shall not change settings, the lockfile, canonical content, agent projections, or any other workspace state; it shall report the deactivation it would apply with a previewed outcome when the entry is enabled, report the request as unchanged when the entry is already disabled, and, when the workspace holds no such entry, refuse the request for a skill, subagent, Knowledge bundle, or Pack and report it as unchanged for an MCP connection, rule, or hook extension.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `cli/activation-follows-desired-state`
- Supersedes: `cli/hooks/disable/preview-is-pure`, `cli/knowledge/disable/preview-is-pure`, `cli/mcps/disable/preview-is-pure`, `cli/packs/disable/preview-is-pure`, `cli/rules/disable/preview-is-pure`, `cli/skills/disable/preview-is-pure`, `cli/subagents/disable/preview-is-pure`
- Open questions: Whether an unconfigured target should refuse for every type, or settle as unchanged for every type, is undecided; the policy is split today and the example table records the split as it stands.
- Additional evidence: process via [`apps/cli-e2e/src/root-activation.e2e.test.ts`](../apps/cli-e2e/src/root-activation.e2e.test.ts) — Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.
- Source: [`packages/core/workspace-features/src/lifecycle/activation/disable-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/activation/disable-preview-is-pure.spec.ts)

##### Enable preview describes the activation without changing any state

- Requirement: `cli/enable/preview-is-pure`
- Owner: `workspace-features`
- Statement: When enable runs in preview mode against a workspace entry of any managed type — skill, subagent, MCP connection, rule, hook extension, Knowledge bundle, or Pack — it shall not change settings, the lockfile, canonical content, agent projections, or any other workspace state; it shall report the activation it would apply with a previewed outcome when the entry is disabled, report the request as unchanged when the entry is already enabled, and, when the workspace holds no such entry, refuse the request for a skill, subagent, Knowledge bundle, or Pack and report it as unchanged for an MCP connection, rule, or hook extension.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `cli/activation-follows-desired-state`
- Supersedes: `cli/hooks/enable/preview-is-pure`, `cli/knowledge/enable/preview-is-pure`, `cli/mcps/enable/preview-is-pure`, `cli/packs/enable/preview-is-pure`, `cli/rules/enable/preview-is-pure`, `cli/skills/enable/preview-is-pure`, `cli/subagents/enable/preview-is-pure`
- Open questions: Whether an unconfigured target should refuse for every type, or settle as unchanged for every type, is undecided; the policy is split today and the example table records the split as it stands.
- Additional evidence: process via [`apps/cli-e2e/src/root-activation.e2e.test.ts`](../apps/cli-e2e/src/root-activation.e2e.test.ts) — Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.
- Source: [`packages/core/workspace-features/src/lifecycle/activation/enable-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/activation/enable-preview-is-pure.spec.ts)

##### Fork preview describes the new authored extension without changing any state

- Requirement: `cli/fork/preview-is-pure`
- Owner: `workspace-features`
- Statement: When fork runs in preview mode against a resolvable source extension, it shall report the authored extension it would create with a previewed outcome and shall not create authored content or change settings, the lockfile, or the source extension.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the fork use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Source: [`packages/core/workspace-features/src/authoring/fork/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/fork/preview-is-pure.spec.ts)

##### Hook extension configuration preview validates values without writing or executing code

- Requirement: `cli/hooks/configure/preview-is-pure`
- Owner: `workspace-features`
- Statement: When Hook extension configuration is previewed, AXM shall validate the proposed consumer values and report the planned configuration without changing settings, accepted resolutions, package content, native configuration, or verification receipts and without executing package code; invalid values shall be refused without mutation.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Byte snapshots and a script sentinel observe filesystem mutation and implicit package execution.
- Methods: example, decision-table
- Derived from: `cli/hooks/configure/preserves-acquisition-and-package-content`
- Source: [`packages/core/workspace-features/src/configuration/hooks/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/hooks/preview-is-pure.spec.ts)

##### Native Hook export preview changes no state

- Requirement: `cli/hooks/export/preview-is-pure`
- Owner: `workspace-features`
- Statement: Hook export preview shall validate the selected implementation and destination and describe the native bundle without executing package code or changing package content, workspace state, native registrations, or destination files.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: A real temporary project records every byte before and after the production export preview.
- Methods: example
- Source: [`packages/core/workspace-features/src/authoring/hooks/export-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/hooks/export-preview-is-pure.spec.ts)

##### Native Hook import preview changes no state

- Requirement: `cli/hooks/import/preview-is-pure`
- Owner: `workspace-features`
- Statement: Hook import preview shall validate the native source and describe the inactive authored extension without executing package code or changing native source, settings, accepted state, authored content, or agent configuration.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: A real temporary project records every byte before and after the production import preview.
- Methods: example
- Source: [`packages/core/workspace-features/src/authoring/import/hooks-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/import/hooks-preview-is-pure.spec.ts)

##### Hook creation preview describes the scaffold without creating any state

- Requirement: `cli/hooks/new/preview-is-pure`
- Owner: `workspace-features`
- Statement: When hook creation is previewed for an owner the workspace authors, it shall report the manifest, entrypoint, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent hook configurations; a previewed creation the workspace refuses shall likewise change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/hooks/new/creates-enabled-workspace-content`
- Source: [`packages/core/workspace-features/src/authoring/create/hooks/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/create/hooks/preview-is-pure.spec.ts)

##### Install preview describes the plan without changing any state

- Requirement: `cli/install/preview-is-pure`
- Owner: `workspace-features`
- Statement: When an install of any extension type runs in preview mode, it shall not change settings, the lockfile, canonical content, or agent projections; when the request passes the applicable checks and requires workspace changes, it shall report the planned closure with a previewed outcome, including any publisher change the acceptance would make; and when the requested source cannot be resolved or configured readers require incompatible representations of a shared native target, it shall report the problem and still change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `cli/hooks/install/preview-is-pure`, `cli/knowledge/install/preview-is-pure`, `cli/mcps/install/preview-is-pure`, `cli/packs/install/preview-is-pure`, `cli/rules/install/preview-is-pure`, `cli/skills/install/preview-is-pure`, `cli/subagents/install/preview-is-pure`
- Supersedes: `cli/hooks/install/preview-is-pure`, `cli/knowledge/install/preview-is-pure`, `cli/mcps/install/preview-is-pure`, `cli/packs/install/preview-is-pure`, `cli/rules/install/preview-is-pure`, `cli/skills/install/preview-is-pure`, `cli/subagents/install/preview-is-pure`
- Source: [`packages/core/workspace-features/src/lifecycle/install/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/preview-is-pure.spec.ts)

##### Repeat installs reuse accepted content and preserve conflicting copies

- Requirement: `cli/install/reinstall-is-idempotent`
- Owner: `workspace-features`
- Statement: At the same accepted constraint, a repeated install of a direct extension or Pack member shall report proven satisfaction as unchanged and unresolved materialization as unknown in preview, leave a satisfied installation unchanged, restore a wholly absent package only from the accepted snapshot, and refuse to replace a present partial or modified copy without altering the affected workspace state.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/install/reinstall-is-idempotent.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/reinstall-is-idempotent.spec.ts)

##### Instruction region adoption preview leaves both scopes unchanged

- Requirement: `cli/instructions/adopt/preview-is-pure`
- Owner: `workspace-features`
- Statement: When instruction region adoption runs in preview mode, AXM shall report the projection record it would make with a previewed outcome, without modifying instruction files, the lockfile, canonical sources, settings, or any other state in the selected or unselected scope. A refused preview shall also leave both scopes unchanged.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Byte-identical snapshots of both scopes establish that native files and accepted sources remain unchanged.
- Methods: example, decision-table
- Derived from: `cli/instructions/adopt/records-current-projection`
- Source: [`packages/core/workspace-features/src/configuration/instructions/adopt-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/adopt-preview-is-pure.spec.ts)

##### Disabling already disabled instruction-file management is a successful no-op

- Requirement: `cli/instructions/disable/disable-is-idempotent`
- Owner: `workspace-features`
- Statement: When instruction-file management is disabled while already disabled, AXM shall report a no-op outcome and shall not change settings.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/instructions/management-is-explicit`
- Supersedes: `cli/instructions/management-is-explicit`
- Source: [`packages/core/workspace-features/src/configuration/instructions/disable-is-idempotent.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/disable-is-idempotent.spec.ts)

##### Instruction management disable preview describes the removals without changing any state

- Requirement: `cli/instructions/disable/preview-is-pure`
- Owner: `workspace-features`
- Statement: When instructions disable runs in preview mode for a workspace with managed instruction files, it shall report the recorded choice and owned aliases it would remove with a previewed outcome and shall not change settings, alias files, ignore regions, or any other workspace state.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/instructions/disable/removes-only-owned-aliases`
- Open questions: A preview whose request is already satisfied settles as a no-op here because the instructions use case detects 'already current' before planning, while install's satisfied preview reports 'previewed'. The plan-family decision at workspace-operations — whether every planner settles the satisfied case before planning — determines which outcome this example asserts; until then it records current behaviour.
- Source: [`packages/core/workspace-features/src/configuration/instructions/disable-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/disable-preview-is-pure.spec.ts)

##### Enabling the same instruction configuration is a successful no-op

- Requirement: `cli/instructions/enable/enable-is-idempotent`
- Owner: `workspace-features`
- Statement: When instruction-file management is enabled with the already-current source file and ignore policy, AXM shall report a no-op and leave settings, source content, aliases and ignore entries unchanged.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `packages/core/workspace-features/src/configuration/instructions/manage-instructions.ts`
- Source: [`packages/core/workspace-features/src/configuration/instructions/enable-is-idempotent.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/enable-is-idempotent.spec.ts)

##### Instruction management enable preview describes the aliases without changing any state

- Requirement: `cli/instructions/enable/preview-is-pure`
- Owner: `workspace-features`
- Statement: When instructions enable runs in preview mode for a workspace whose instruction files are unmanaged, it shall report the recorded choice and alias files it would create with a previewed outcome and shall not change settings, alias files, ignore regions, or any other workspace state.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/instructions/enable/records-choice-and-reconciles-aliases`
- Additional evidence: process via [`apps/cli-e2e/src/instructions-file-options.e2e.test.ts`](../apps/cli-e2e/src/instructions-file-options.e2e.test.ts) — The installed parser selects an authored file and gitignore policy, and the disk witness compares the requested source, aliases, settings and ignore region before and after preview and apply.
- Source: [`packages/core/workspace-features/src/configuration/instructions/enable-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/enable-preview-is-pure.spec.ts)

##### An interrupted workspace change leaves authoritative files whole and names a way back

- Requirement: `cli/interruption-preserves-authority-and-reports-recovery`
- Owner: `cli-e2e`
- Statement: When a workspace change is interrupted, AXM shall leave every authoritative file either wholly as it was or wholly as committed, shall keep closures that had settled committed and restore closures in flight when it can, and shall report the interruption with each unit's disposition and a recovery route, without promising to finish, resume, or roll back the interrupted request.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: Signal delivery, atomic replacement, and lock reclamation are process and filesystem facts an in-memory port cannot establish.
- Methods: example
- Derived from: `cli/mutations-are-closure-atomic`, `docs/architecture/workspace/execution.md`, `docs/architecture/decisions/closure-atomicity-and-recovery.md`
- Additional evidence: process via [`apps/cli-e2e/src/publication-lock-interruption.e2e.test.ts`](../apps/cli-e2e/src/publication-lock-interruption.e2e.test.ts) — A real CLI publisher waits on a native lock owned by the live test process. SIGINT must exit after cleaning only the waiting publisher's staged state, preserve the owner's bytes and existing publication, and permit a later invocation after release.
- Additional evidence: process via [`apps/cli-e2e/src/signal-interruption.e2e.test.ts`](../apps/cli-e2e/src/signal-interruption.e2e.test.ts) — Delivers a real signal to the built binary mid-read, so the stderr termination event with its declared code and the signal exit code are observed from outside the process rather than derived in memory.
- Source: [`apps/cli-e2e/src/interruption-preserves-authority-and-reports-recovery.spec.ts`](../apps/cli-e2e/src/interruption-preserves-authority-and-reports-recovery.spec.ts)

##### Knowledge bundle creation preview describes the scaffold without creating any state

- Requirement: `cli/knowledge/new/preview-is-pure`
- Owner: `workspace-features`
- Statement: When knowledge bundle creation is previewed, it shall report the manifest, bundle index, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, or canonical content; a previewed creation refused because the name is already authored shall likewise change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/knowledge/new/creates-enabled-workspace-content`
- Source: [`packages/core/workspace-features/src/authoring/create/knowledge/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/create/knowledge/preview-is-pure.spec.ts)

##### Login replaces a stored session only when the Registry rejects it

- Requirement: `cli/login/only-a-rejected-session-starts-a-new-sign-in`
- Owner: `registry-access`
- Statement: When login finds a stored session, AXM shall ask the Registry who it is through the transport that renews a stored session, without naming the stored access token; it shall start a new sign-in when the Registry rejects the credential, and shall report the failure and start no sign-in when the Registry cannot be asked.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/authentication/login.ts`
- Assumptions: The transport renews a stored session before and after a rejection, as cli/session/renews-the-stored-session-once requires, so a rejection that reaches login is the Registry's answer about the session and not about a lapsed access token.
- Source: [`packages/supporting/registry-access/src/authentication/only-a-rejected-session-starts-a-new-sign-in.spec.ts`](../packages/supporting/registry-access/src/authentication/only-a-rejected-session-starts-a-new-sign-in.spec.ts)

##### Inline MCP connection add preview describes the entry without changing any state

- Requirement: `cli/mcps/add/preview-is-pure`
- Owner: `workspace-features`
- Statement: When mcps add runs in preview mode for an inline MCP connection the workspace does not yet configure, it shall describe configuring a connection and report the settings entry and native realization it would apply with a previewed outcome and shall not change settings, native MCP configuration, or any other workspace state.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/mcps/add/records-and-realizes-inline-configuration`
- Source: [`packages/core/workspace-features/src/configuration/inline-mcp/add-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/inline-mcp/add-preview-is-pure.spec.ts)

##### MCP adoption preview describes the change without changing workspace state

- Requirement: `cli/mcps/adopt/preview-is-pure`
- Owner: `workspace-features`
- Statement: When mcps adopt previews unmanaged native connections, it shall count the selected connections in a successful batch and describe the inline ownership transfers and blockers without changing settings, the lockfile, any authored extension, or any native agent MCP configuration.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/mcps/adopt/adoption-reaches-every-configured-agent`, `cli/mcps/import/preview-is-pure`
- Additional evidence: process via [`apps/cli-e2e/src/command.e2e.test.ts`](../apps/cli-e2e/src/command.e2e.test.ts) — Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.
- Source: [`packages/core/workspace-features/src/configuration/mcp-adoption/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/mcp-adoption/preview-is-pure.spec.ts)

##### MCP import conversion preview describes the change without changing workspace state

- Requirement: `cli/mcps/import/preview-is-pure`
- Owner: `workspace-features`
- Statement: When mcps import previews conversion of a native server into an authored extension, whether or not it would enable the extension, it shall describe the extension, settings declaration, and native file changes without writing any workspace state or requesting confirmation.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production authoring reads and changes a native temporary workspace; file snapshots observe source preservation, declarations and realized outputs.
- Methods: example, decision-table
- Derived from: `cli/mcps/import/creates-authored-package-from-native-server`
- Source: [`packages/core/workspace-features/src/authoring/import/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/import/preview-is-pure.spec.ts)

##### Repeating an inline MCP connection addition is a successful no-op

- Requirement: `cli/mcps/inline-lifecycle-is-idempotent`
- Owner: `workspace-features`
- Statement: When an inline MCP connection is added again with an identical definition, whatever transport it carries, or its removal is repeated after it is already gone, AXM shall report a no-op outcome and shall change neither the recorded entry nor its native projection.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: decision-table
- Derived from: `cli/mcps/add/records-and-realizes-inline-configuration`, `cli/uninstall/is-idempotent`
- Additional evidence: process via [`apps/cli-e2e/src/command.e2e.test.ts`](../apps/cli-e2e/src/command.e2e.test.ts) — Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.
- Source: [`packages/core/workspace-features/src/configuration/inline-mcp/inline-lifecycle-is-idempotent.spec.ts`](../packages/core/workspace-features/src/configuration/inline-mcp/inline-lifecycle-is-idempotent.spec.ts)

##### New MCP server preview describes the scaffold without changing any state

- Requirement: `cli/mcps/new/preview-is-pure`
- Owner: `workspace-features`
- Statement: When mcps new runs in preview mode for a name that is not yet authored, it shall report the inactive extension and settings it would create with a previewed outcome and shall not change settings, the authored source root, or agent MCP configuration.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write — settings, authored root, and agent MCP config — that could have happened.
- Methods: example
- Derived from: `packages/core/workspace-features/src/authoring/create/scaffolds/mcp-server.ts`
- Source: [`packages/core/workspace-features/src/authoring/create/mcp-connections/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/create/mcp-connections/preview-is-pure.spec.ts)

##### A workspace change that cannot complete leaves each semantic closure either fully committed or fully restored

- Requirement: `cli/mutations-are-closure-atomic`
- Owner: `workspace-kernel`
- Statement: When a workspace change cannot complete, AXM shall write nothing for a request refused before application or whose prepared candidate is found stale under the workspace lock, shall restore the settings, lockfile, canonical content, and owned projections that a failed semantic closure had changed while leaving independently settled closures committed, and shall report every closure's outcome and any retained state as a failed operation outcome that automation can distinguish.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Closure execution, rollback, and settlement are decided by the plan pipeline over a real temporary workspace; the durable-file effects the rule is about are observable there without a process boundary.
- Methods: decision-table, example
- Derived from: `docs/architecture/workspace/execution.md`, `docs/architecture/decisions/closure-atomicity-and-recovery.md`
- Assumptions: The nonzero exit an operator observes is the CLI's mapping of these outcomes; cli/exit-codes-match-published-reference owns that mapping and carries the partial and interrupted rows.; The three refusal rows carry the refusal facts of the routes that produce them; the route-level admission grammar is owned by cli/install/non-installable-sources-do-not-mutate.
- Limitation: Remote Registry effects are not restored; cli/publish/outcomes-distinguish-unresolved-uploads owns their reporting. Retires when: The Registry gains a transactional publish contract.
- Source: [`packages/core/workspace-kernel/src/planning/plan/mutations-are-closure-atomic.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/mutations-are-closure-atomic.spec.ts)

##### Structured native configuration changes follow values rather than formatting

- Requirement: `cli/native-projections-compare-by-decoded-value`
- Owner: `workspace-features`
- Statement: When a structured native projection is re-serialized with an equivalent decoded value, reconciliation shall report it current and preserve the file, and when its decoded value diverges from the desired configuration, reconciliation shall report the divergence in preview and restore the desired value on apply if every native option can be represented. A conflicting Antigravity endpoint or an option AXM cannot preserve shall block both preview and application.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/projection-currency-follows-state-authority`
- Assumptions: An inline connection and a Pack-supplied Registry connection are the two ways a structured MCP projection enters desired state, so one of each stands for every structured native projection.
- Source: [`packages/core/workspace-features/src/sync/native-projections-compare-by-decoded-value.spec.ts`](../packages/core/workspace-features/src/sync/native-projections-compare-by-decoded-value.spec.ts)

##### Offline invocations prohibit network activity

- Requirement: `cli/network/offline-prohibits-network`
- Owner: `cli`
- Statement: When --offline is enabled, AXM shall prohibit invocation-initiated network requests, authentication listeners, background network work and arbitrary subprocess execution without enforced network isolation, while retaining local filesystem operations and refusing remote access requirements explicitly.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The production transport and subprocess Layers run over native local files; controlled HTTP transports observe dispatch refusal.
- Methods: example
- Limitation: These examples do not establish separate-process or compiled-binary network silence across every command family. Retires when: Process-level scenarios independently observe network and subprocess activity for local, remote-cache, authentication and background paths.
- Additional evidence: process via [`apps/cli-e2e/src/offline.e2e.test.ts`](../apps/cli-e2e/src/offline.e2e.test.ts) — Real CLI invocations address a controlled HTTP origin for Registry, telemetry and trace export; its independent request journal must remain empty offline and observe an online control request.
- Source: [`apps/cli/src/cli-runtime/offline.spec.ts`](../apps/cli/src/cli-runtime/offline.spec.ts)

##### Pack add preview describes the dependency without changing any state

- Requirement: `cli/packs/add/preview-is-pure`
- Owner: `workspace-features`
- Statement: When packs add runs in preview mode against an installed extension, it shall report the dependency it would record with a previewed outcome and shall not change the pack manifest, settings, the lockfile, or any installed content.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the membership use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/packs/add/records-member-as-pack-dependency`
- Source: [`packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/pack-membership/add-to-pack-preview-is-pure.spec.ts)

##### Pack creation preview describes the scaffold without creating any state

- Requirement: `cli/packs/new/preview-is-pure`
- Owner: `workspace-features`
- Statement: When pack creation is previewed, it shall report the manifest and settings entry it would create with a previewed outcome and shall not create the authored package or record the pack; a previewed creation refused because the pack is already authored shall likewise change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/packs/new/records-workspace-authorship`
- Source: [`packages/core/workspace-features/src/authoring/create/packs/new-pack-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/create/packs/new-pack-preview-is-pure.spec.ts)

##### Pack remove preview describes the removal without changing any state

- Requirement: `cli/packs/remove/preview-is-pure`
- Owner: `workspace-features`
- Statement: When packs remove runs in preview mode against a recorded member, it shall report the dependency it would remove with a previewed outcome and shall not change the pack manifest, settings, the lockfile, or any installed content.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the membership use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/packs/add/records-member-as-pack-dependency`
- Source: [`packages/core/workspace-features/src/authoring/pack-membership/remove-from-pack-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/pack-membership/remove-from-pack-preview-is-pure.spec.ts)

##### Pack unpack preview describes the promotions without changing any state

- Requirement: `cli/packs/unpack/preview-is-pure`
- Owner: `workspace-features`
- Statement: When packs unpack runs in preview mode against an installed pack, it shall report the members it would promote to direct entries and the pack it would remove with a previewed outcome and shall not change settings, the lockfile, canonical content, or agent projections; and when the named pack is not configured it shall report that and change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `cli/install/preview-is-pure`
- Source: [`packages/core/workspace-features/src/lifecycle/unpack/unpack-preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/unpack/unpack-preview-is-pure.spec.ts)

##### A preview reads the same with or without advance approval and spends none of it

- Requirement: `cli/preview-does-not-consume-approval`
- Owner: `workspace-kernel`
- Statement: When a command that offers both assessment and advance approval runs in preview mode, it shall render the same candidate whether or not approval accompanies the request, shall ask for no confirmation, and a later unattended apply without approval shall still stop as approval required with nothing changed.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Boundary rationale: Whether an approval is spent is decided by the execution resolution over one prepared candidate; no process or filesystem fact is involved.
- Methods: example
- Derived from: `cli/demote/preview-is-pure`
- Assumptions: That a real workspace plan carries the confirmable `replace-workspace-authority` risk is witnessed by cli/demote/preview-is-pure at the owning feature; this rule owns only what a preview does with such a risk and with the approval a request carries.
- Source: [`packages/core/workspace-kernel/src/planning/plan/preview-does-not-consume-approval.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/preview-does-not-consume-approval.spec.ts)

##### Generated document currency follows authoritative inputs, not rendered bytes

- Requirement: `cli/projection-currency-follows-state-authority`
- Owner: `workspace-features`
- Statement: Reconciliation shall judge a generated document current by its authoritative inputs and generation record rather than its rendered bytes, preserving body rewrites while inputs are unchanged and regenerating when inputs change or the generated document is missing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Reconciliation is what judges currency; running it over a real workspace shows exactly which bytes it leaves alone and which it regenerates.
- Methods: decision-table, example
- Derived from: `packages/core/workspace-features/src/configuration/instructions/instruction-copy-currency.test.ts`
- Limitation: The supporting lint cross-check — that a rewritten managed body produces no `workspace/projection-ownership-valid` finding — is not exercised here: a reconciliation cannot import the lint feature, and lint cannot produce a validly generated document without running one. The reconciliation side of the same fact is exercised: the rewritten body is reported as nothing to reconcile. Retires when: `@agentxm/workspace-features/linting` gains a test that runs its ownership rule over a generated document whose body was rewritten and whose marker and generation record are intact.
- Limitation: The direct instruction-management copy rows run beside their owner in `packages/core/workspace-features/src/configuration/instructions/instruction-copy-currency.test.ts`. The authored Rule/Knowledge rows here cover contributor currency, read-only inventory, and sync recovery; the Rule row also checks declared dependent-copy updates, while initial Rule/Knowledge/Hook-fallback previews and Rule withdrawal exercise prospective sources and retained authored prose. Unrelated nested copies remain unchanged. These fixtures inject symlink-creation refusal; they do not establish Windows permissions, native symlink probing, or Windows filesystem behavior. The dedicated Windows instruction suite supplies that evidence separately. Retires when: Retain the same instruction-copy currency observations through real symlink-unavailable environments on each supported platform, alongside separately attributable Windows execution.
- Additional evidence: process via [`apps/cli-e2e/src/packs.e2e.test.ts`](../apps/cli-e2e/src/packs.e2e.test.ts) — Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.
- Additional evidence: process via [`apps/cli-e2e/src/projection-currency.e2e.test.ts`](../apps/cli-e2e/src/projection-currency.e2e.test.ts) — Runs a real Markdown formatter between projection and the packaged CLI, then proves both lint views, sync, and reinstall preserve the formatted bytes.
- Source: [`packages/core/workspace-features/src/sync/projection-currency-follows-state-authority.spec.ts`](../packages/core/workspace-features/src/sync/projection-currency-follows-state-authority.spec.ts)

##### Publish preview reports the admitted publication set without distributing anything

- Requirement: `cli/publish/preview-is-pure`
- Owner: `workspace-features`
- Statement: When publish runs in preview mode, AXM shall report the admitted publication set or, for a signed-out person, report sign-in as the unmet precondition for the same selection, without contacting the target registry for anything but reads, uploading anything, or changing settings, the lockfile, or authored content.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example
- Derived from: `cli/publish/preview-is-pure-and-gate-is-fixed`, `cli/publish/publication-gate-is-fixed`, `cli/hooks/publish/preview-is-pure`, `cli/knowledge/publish/preview-is-pure`, `cli/mcps/publish/preview-is-pure`, `cli/packs/publish/preview-is-pure`, `cli/rules/publish/preview-is-pure`, `cli/skills/publish/preview-is-pure`, `cli/subagents/publish/preview-is-pure`
- Supersedes: `cli/publish/preview-is-pure-and-gate-is-fixed`, `cli/hooks/publish/preview-is-pure`, `cli/knowledge/publish/preview-is-pure`, `cli/mcps/publish/preview-is-pure`, `cli/packs/publish/preview-is-pure`, `cli/rules/publish/preview-is-pure`, `cli/skills/publish/preview-is-pure`, `cli/subagents/publish/preview-is-pure`
- Assumptions: Which routes accept --preview and refuse --yes is command grammar, asserted over every route by cli/preview-uses-the-canonical-flag rather than per type here.
- Additional evidence: process via [`apps/cli-e2e/src/http-registry.e2e.test.ts`](../apps/cli-e2e/src/http-registry.e2e.test.ts) — Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.
- Source: [`packages/core/workspace-features/src/publishing/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/publishing/preview-is-pure.spec.ts)

##### Rule creation preview describes the scaffold without creating any state

- Requirement: `cli/rules/new/preview-is-pure`
- Owner: `workspace-features`
- Statement: When rule creation is previewed for an owner the workspace authors, it shall report the manifest, body, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or the shared instruction surface; a previewed creation the workspace refuses shall likewise change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/rules/new/creates-enabled-workspace-content`
- Source: [`packages/core/workspace-features/src/authoring/create/instructions/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/create/instructions/preview-is-pure.spec.ts)

##### Concurrent invocations spend one refresh token and end with one session

- Requirement: `cli/session/concurrent-renewal-spends-one-refresh-token`
- Owner: `registry-access`
- Statement: When several invocations sharing a credential home renew the same session at once, AXM shall present the refresh token to the Registry once, leave exactly one valid session stored, answer every invocation with the session that was stored, and, when the Registry ends the session, erase it and answer every invocation that it ended without presenting the refused refresh token again.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/credentials/session-refresh.ts`, `packages/supporting/registry-access/src/credentials/credential-store.ts`
- Assumptions: Registry refresh tokens rotate with reuse detection: presenting a spent one ends the whole family.
- Additional evidence: process via [`apps/cli-e2e/src/concurrent-session-renewal.e2e.test.ts`](../apps/cli-e2e/src/concurrent-session-renewal.e2e.test.ts) — Only separate processes over one credential home exercise the cross-process file lock and the re-read under it; an in-memory permit shared by fibers proves neither.
- Source: [`packages/supporting/registry-access/src/credentials/concurrent-renewal-spends-one-refresh-token.spec.ts`](../packages/supporting/registry-access/src/credentials/concurrent-renewal-spends-one-refresh-token.spec.ts)

##### Initialization preview describes the workspace it would create without creating it

- Requirement: `cli/setup/preview-is-pure`
- Owner: `workspace-features`
- Statement: When axm init runs in preview mode, it shall report the workspace it would initialize with a previewed outcome and shall not create settings, the lockfile, the runtime directory, instruction files, or any agent output, whether or not preapproval accompanies the preview.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
- Methods: example
- Derived from: `cli/setup/preview-resolves-inputs-without-prompts`
- Source: [`packages/core/workspace-features/src/configuration/setup/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/configuration/setup/preview-is-pure.spec.ts)

##### Handoff preview preserves both managers' authority

- Requirement: `cli/skills/handoff/preview-is-pure`
- Owner: `cli-e2e`
- Statement: Skills handoff preview shall describe the selected transfer without creating AXM settings or changing the former manager lock or native payload; applying the same explicit selection shall transfer management while preserving unrelated records.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The shipped CLI owns selecting the manager's default scope, first-use workspace state, preview mode, and the subsequent apply invocation.
- Methods: example, decision-table
- Derived from: `cli/skills/handoff-preserves-selected-ownership`
- Source: [`apps/cli-e2e/src/handoff-preview-is-pure.spec.ts`](../apps/cli-e2e/src/handoff-preview-is-pure.spec.ts)

##### Skill import preview describes the conversion without changing any state

- Requirement: `cli/skills/import/preview-is-pure`
- Owner: `workspace-features`
- Statement: When skills import runs in preview mode against a native skill, it shall report the managed extension it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, agent projections, or the native source.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the import use case: a preview stages the converted package into a temporary directory and returns before the workspace transaction opens, so a real project directory observes both that nothing under the workspace moved and that the native document is byte-identical.
- Methods: example
- Derived from: `apps/cli-e2e/src/fork-import.e2e.test.ts`
- Source: [`packages/core/workspace-features/src/authoring/import/skills/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/import/skills/preview-is-pure.spec.ts)

##### Skill creation preview describes the scaffold without creating any state

- Requirement: `cli/skills/new/preview-is-pure`
- Owner: `workspace-features`
- Statement: When skill creation is previewed for an owner the workspace authors, it shall report the manifest, content, settings entry, and agent locations it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent projections; a previewed creation the workspace refuses shall likewise change nothing. An existing native entry without creation authority shall be refused before reporting readiness.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/skills/new/scaffolds-for-every-configured-agent`
- Source: [`packages/core/workspace-features/src/authoring/create/skills/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/create/skills/preview-is-pure.spec.ts)

##### Subagent import preview describes the conversion without changing any state

- Requirement: `cli/subagents/import/preview-is-pure`
- Owner: `workspace-features`
- Statement: When subagents import runs in preview mode against a native subagent, it shall report the managed extension it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, agent projections, or the native source.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the import use case: a preview stages the converted package into a temporary directory and returns before the workspace transaction opens, so a real project directory observes both that nothing under the workspace moved and that the native document is byte-identical.
- Methods: example
- Derived from: `cli/skills/import/preview-is-pure`, `apps/cli-e2e/src/fork-import.e2e.test.ts`
- Source: [`packages/core/workspace-features/src/authoring/import/subagents/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/import/subagents/preview-is-pure.spec.ts)

##### Subagent creation preview describes the scaffold without creating any state

- Requirement: `cli/subagents/new/preview-is-pure`
- Owner: `workspace-features`
- Statement: When subagent creation is previewed for an owner the workspace authors, it shall report the manifest, content, and settings entry it would create with a previewed outcome and shall not change settings, the lockfile, authored source, canonical content, or agent projections; a previewed creation the workspace refuses shall likewise change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the creation use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Derived from: `cli/subagents/new/scaffolds-for-every-configured-agent`
- Source: [`packages/core/workspace-features/src/authoring/create/subagents/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/create/subagents/preview-is-pure.spec.ts)

##### Sync does not report convergence from stale workspace observations

- Requirement: `cli/sync/no-op-convergence-validates-current-observation`
- Owner: `workspace-features`
- Statement: When a managed projection disappears, workspace settings change, or an owned aggregate changes during observation, sync shall not report a no-op based on the earlier observed state.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/sync/realizes-desired-state`
- Source: [`packages/core/workspace-features/src/sync/no-op-convergence-validates-current-observation.spec.ts`](../packages/core/workspace-features/src/sync/no-op-convergence-validates-current-observation.spec.ts)

##### Sync preview describes required changes without applying them

- Requirement: `cli/sync/preview-is-pure`
- Owner: `workspace-features`
- Statement: When sync runs in preview mode against a workspace whose managed state has drifted from desired state, it shall report the reconciliation it would apply with a previewed outcome, including the physical native units and their authority, their configured consumers, aliases and proposed changes before first acquisition when source content is known, and shall not change settings, the lockfile, canonical content, or agent projections. Combining dependent work into one closure shall preserve those native unit details without multiplying shared physical units. Applying a prepared reconciliation under changed captured native routing inputs shall refuse the stale candidate without writes and require a fresh proposal for the new locations.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/sync/realizes-desired-state`
- Source: [`packages/core/workspace-features/src/sync/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/sync/preview-is-pure.spec.ts)

##### Sync realizes desired additions and removes what desired state no longer includes

- Requirement: `cli/sync/realizes-desired-state`
- Owner: `workspace-features`
- Statement: Sync shall realize desired installations and activation within all types or the union of explicitly selected types without duplicates, accepting a first resolution when absent and restoring missing content only from its accepted identity, shall remove unreachable accepted records, verified acquired installations and obsolete owned file outputs when reachability and ownership are established, retain native MCP and Hook registrations after lost reachability, and retain canonical content and accepted source integrity while native registrations reference its code, preserving authored and unowned content, shall keep the owned outputs of every desired extension whose own closure is blocked in a run that commits others, and shall report convergence only when every required postcondition in its scope is satisfied. A missing bundled AXM skill shall block sync with a scoped bundled install recovery instead of resolving an authored workspace source.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/sync/preserves-configuration-and-resolutions`
- Source: [`packages/core/workspace-features/src/sync/realizes-desired-state.spec.ts`](../packages/core/workspace-features/src/sync/realizes-desired-state.spec.ts)

##### Unarchive uses the observed revision

- Requirement: `cli/unarchive/restores-at-the-observed-revision`
- Owner: `workspace-features`
- Statement: The unarchive command shall read the selected extension's archival revision, use that exact revision as the removal precondition, and report either the acknowledged restoration or the Registry's rejected precondition without replaying the write.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `apps/cli/src/root/lifecycle/command.ts`, `packages/core/workspace-features/src/publishing/lifecycle/archival.ts`
- Source: [`packages/core/workspace-features/src/publishing/archival/unarchives-at-the-observed-revision.spec.ts`](../packages/core/workspace-features/src/publishing/archival/unarchives-at-the-observed-revision.spec.ts)

##### Deprecation removal uses the observed revision

- Requirement: `cli/undeprecate/removes-guidance-at-the-observed-revision`
- Owner: `workspace-features`
- Statement: The undeprecate command shall read the selected extension's deprecation revision, use that exact revision as the removal precondition, and report the Registry's acknowledged transition without silently replacing a rejected precondition.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `apps/cli/src/root/lifecycle/command.ts`, `apps/cli/src/root/lifecycle/command.test.ts`
- Source: [`packages/core/workspace-features/src/publishing/deprecation/removes-guidance-at-the-observed-revision.spec.ts`](../packages/core/workspace-features/src/publishing/deprecation/removes-guidance-at-the-observed-revision.spec.ts)

##### Uninstalling an extension the workspace does not desire is a safe no-op

- Requirement: `cli/uninstall/is-idempotent`
- Owner: `workspace-features`
- Statement: When uninstall targets an extension or MCP connection absent from desired state, it shall report a no-op and shall change no configuration, resolution, canonical content, or agent projection. Equivalent literal selectors shall name the same local subject in the no-op result.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: decision-table
- Derived from: `cli/mcps/inline-lifecycle-is-idempotent`
- Additional evidence: process via [`apps/cli-e2e/src/root-uninstall.e2e.test.ts`](../apps/cli-e2e/src/root-uninstall.e2e.test.ts) — Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/is-idempotent.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/is-idempotent.spec.ts)

##### Uninstall preserves unrelated and unowned files

- Requirement: `cli/uninstall/preserves-unrelated-and-unowned-state`
- Owner: `workspace-features`
- Statement: When an extension is uninstalled, AXM shall preserve unrelated workspace files, unowned file artifacts, unselected native configuration, and the original local or workspace-authored source package. Explicit native cleanup shall withdraw only the captured MCP name or Hook registrations in configured agents and the selected scope.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: decision-table, example
- Derived from: `cli/every-type-completes-the-shared-lifecycle`, `cli/mcps/uninstall/preserves-unowned-native-entries`
- Supersedes: `cli/every-type-completes-the-shared-lifecycle`, `cli/mcps/uninstall/preserves-unowned-native-entries`
- Additional evidence: process via [`apps/cli-e2e/src/command.e2e.test.ts`](../apps/cli-e2e/src/command.e2e.test.ts) — Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.
- Additional evidence: process via [`apps/cli-e2e/src/native-round-trip.e2e.test.ts`](../apps/cli-e2e/src/native-round-trip.e2e.test.ts) — Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.
- Additional evidence: process via [`apps/cli-e2e/src/root-install.e2e.test.ts`](../apps/cli-e2e/src/root-install.e2e.test.ts) — Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/preserves-unrelated-and-unowned-state.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/preserves-unrelated-and-unowned-state.spec.ts)

##### Uninstall preview describes the removal without changing any state

- Requirement: `cli/uninstall/preview-is-pure`
- Owner: `workspace-features`
- Statement: When an uninstall of any extension type runs in preview mode, it shall not change settings, the lockfile, canonical content, or agent projections; when the request names a desired extension and passes the applicable checks, it shall report the removal it would apply with a previewed outcome; and when it names a target the workspace does not desire, it shall withdraw nothing and still change nothing, settling as a no-op with no unit for a skill, subagent, rule, hook extension, Knowledge bundle, or Pack and as a previewed unit that declares no removal for an MCP connection.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `cli/uninstall/is-idempotent`, `cli/hooks/uninstall/preview-is-pure`, `cli/knowledge/uninstall/preview-is-pure`, `cli/mcps/uninstall/preview-is-pure`, `cli/packs/uninstall/preview-is-pure`, `cli/rules/uninstall/preview-is-pure`, `cli/skills/uninstall/preview-is-pure`, `cli/subagents/uninstall/preview-is-pure`
- Supersedes: `cli/hooks/uninstall/preview-is-pure`, `cli/knowledge/uninstall/preview-is-pure`, `cli/mcps/uninstall/preview-is-pure`, `cli/packs/uninstall/preview-is-pure`, `cli/rules/uninstall/preview-is-pure`, `cli/skills/uninstall/preview-is-pure`, `cli/subagents/uninstall/preview-is-pure`
- Open questions: Whether previewing the removal of a target the workspace does not desire should settle as a no-op for every type, rather than as a previewed unit for an MCP connection, is undecided; the example table records the split as it stands.
- Limitation: The MCP-server row witnesses only that previewing the removal of a server the workspace does not desire writes nothing and declares no removal. It cannot witness that the preview reports the target as absent: the settled candidate carries no absent-versus-desired distinction into the resolution, and the agent output statuses that would carry it are attached by the surface that renders the plan, not by this package. Retires when: The settled uninstall candidate carries the absent-versus-desired distinction into the resolution for every type, so the row can assert the report as well as the purity.
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/preview-is-pure.spec.ts)

##### Unyank restores only the explicitly identified version

- Requirement: `cli/unyank/requires-an-exact-version`
- Owner: `workspace-features`
- Statement: The unyank command shall require an exact semantic version, request restoration only for that version, and report restoration only after the Registry acknowledges the request.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `apps/cli/src/root/lifecycle/command.ts`, `apps/cli/src/root/lifecycle/command.test.ts`
- Source: [`packages/core/workspace-features/src/publishing/yank/unyank-requires-an-exact-version.spec.ts`](../packages/core/workspace-features/src/publishing/yank/unyank-requires-an-exact-version.spec.ts)

##### Update validates the facts used to report an unchanged resolution

- Requirement: `cli/update/no-op-validates-current-observation-under-lock`
- Owner: `workspace-features`
- Statement: A change to accepted resolution or declared intent after preparation shall invalidate an update candidate under the lock. Edits confined to unrelated canonical content, native outputs or instruction routes shall be preserved and shall not invalidate an unchanged resolution.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production planning, validation under the workspace lock and settlement services read a native temporary workspace installed from a file Registry; the change is made on disk between planning and apply and the snapshot observes that nothing was written.
- Methods: example
- Derived from: `cli/update/settles-current-entries-before-apply`
- Source: [`packages/core/workspace-features/src/lifecycle/update/no-op-validates-current-observation-under-lock.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/no-op-validates-current-observation-under-lock.spec.ts)

##### Update preview describes the advance without changing any state

- Requirement: `cli/update/preview-is-pure`
- Owner: `workspace-features`
- Statement: When update runs in preview mode against a configured extension of any type whose source offers a newer version the recorded intent allows, it shall report the advance it would apply with a previewed outcome and shall not change settings, the lockfile, canonical content, or agent projections; when the selection names nothing the workspace has configured, it shall report that and change nothing; and when the source cannot supply the advance, it shall report the problem and still change nothing.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/update/advances-resolution-within-intent`, `cli/hooks/update/preview-is-pure`, `cli/knowledge/update/preview-is-pure`, `cli/mcps/update/preview-is-pure`, `cli/packs/update/preview-is-pure`, `cli/rules/update/preview-is-pure`, `cli/skills/update/preview-is-pure`, `cli/subagents/update/preview-is-pure`
- Supersedes: `cli/hooks/update/preview-is-pure`, `cli/knowledge/update/preview-is-pure`, `cli/mcps/update/preview-is-pure`, `cli/packs/update/preview-is-pure`, `cli/rules/update/preview-is-pure`, `cli/skills/update/preview-is-pure`, `cli/subagents/update/preview-is-pure`
- Source: [`packages/core/workspace-features/src/lifecycle/update/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/preview-is-pure.spec.ts)

##### Update reports unchanged resolutions without inspecting installed outputs

- Requirement: `cli/update/settles-current-entries-before-apply`
- Owner: `workspace-features`
- Statement: Update and preview shall settle matching constraints, bindings, accepted identity and dependencies as unchanged without installation, exposure, inspection, repair or repeated install diagnostics, permit HTTP content comparison only when metadata cannot establish identity and never accept incomplete comparisons, report workspace-authoritative entries and pinned selectors as unchanged without claiming installed output, exclude inline MCP connections from package plans, retain selection warnings and refusals and plan material changes with all affected owners and dependencies.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle, acquisition and settlement services read and mutate a native temporary workspace installed from a file Registry, a locally served Git repository and an in-memory HTTP client; accepted rows, canonical packages and native projections are observed on disk.
- Methods: example
- Derived from: `cli/update/advances-resolution-within-intent`
- Supersedes: `workspace/reconciliation/settled-installs-agree-with-install-preflight`
- Source: [`packages/core/workspace-features/src/lifecycle/update/settles-current-entries-before-apply.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/settles-current-entries-before-apply.spec.ts)

##### Update judges a Pack and its members as a unit

- Requirement: `cli/update/settles-current-packs-as-one-unit`
- Owner: `workspace-features`
- Statement: When a selected Pack and its members retain their accepted identity, constraints, bindings and membership, including MCP connections, update and preview shall report one unchanged resolution with applicable warnings and release-age evidence without acquiring, exposing or inspecting installed outputs. A change to any member, manifest, withdrawal or relevant graph problem shall require planning with the affected owners. When a Registry Pack alone advances and live authorization suffices, planning shall show its intact, exactly matched member packages as unchanged and reuse them without extracting them again. The installed tree and shared output shall reflect the selected archive even when its version is unchanged. Preserve source authority, direct and shared dependencies and independent successes.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle, acquisition and settlement services read and mutate a native temporary workspace installed from a file Registry and an in-memory HTTP client; accepted rows, canonical packages and native projections are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/update/settles-current-entries-before-apply`, `cli/update/no-op-validates-current-observation-under-lock`, `cli/update/plans-coherent-groups-and-explains-blockers`
- Source: [`packages/core/workspace-features/src/lifecycle/update/settles-current-packs-as-one-unit.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/settles-current-packs-as-one-unit.spec.ts)

##### Upgrade preserves current and newer installations unless equal-version reinstall is requested

- Requirement: `cli/upgrade/preserves-current-or-newer-installations`
- Owner: `cli-maintenance`
- Statement: AXM shall leave an equal or newer installation unchanged unless equal-version reinstallation is explicitly requested, and shall refuse a downgrade even when reinstallation is requested.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preserves-current-or-newer-installations.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preserves-current-or-newer-installations.spec.ts)

##### Upgrade preview resolves the installation change without performing it

- Requirement: `cli/upgrade/preview-is-pure`
- Owner: `cli-maintenance`
- Statement: When upgrade runs in preview mode against an installation with a newer promoted release, it shall report the installer, the target, and the command it would run with a previewed outcome and shall invoke no installer command, persist no install metadata, and write no update-check cache.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/upgrade/discloses-resolved-ownership-before-mutation`
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preview-is-pure.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/preview-is-pure.spec.ts)

##### Version preview describes the manifest bump without changing any state

- Requirement: `cli/version/preview-is-pure`
- Owner: `workspace-features`
- Statement: When version runs in preview mode against a workspace-authored extension, it shall report the version it would record with a previewed outcome and shall not change the manifest, settings, the lockfile, or any other authored content.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`, `authoring-and-creation`
- Boundary: platform; selection: per-change
- Boundary rationale: Purity is a property of the version use case: a preview resolves the same candidate an apply would and returns before the workspace transaction opens, so a real project directory observes every write that could have happened.
- Methods: example
- Source: [`packages/core/workspace-features/src/authoring/version/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/authoring/version/preview-is-pure.spec.ts)

##### Explicit visibility changes carry operator intent and the observed revision

- Requirement: `cli/visibility/set/uses-explicit-intent-and-observed-revision`
- Owner: `workspace-features`
- Statement: The visibility set command shall require established Registry visibility, submit the requested value as operator intent conditional on the observed revision, and report the acknowledged change without silently replacing a rejected precondition.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: memory; selection: per-change
- Boundary rationale: The explicit setter receives a recorded Registry HTTP port. Its environment contains no workspace location, readers or transaction authority.
- Methods: example, contract
- Derived from: `apps/cli/src/root/visibility/handler.ts`, `AgentXM Registry API 0.1.0`
- Source: [`packages/core/workspace-features/src/publishing/visibility/set-uses-explicit-intent-and-observed-revision.spec.ts`](../packages/core/workspace-features/src/publishing/visibility/set-uses-explicit-intent-and-observed-revision.spec.ts)

##### Yank submits the explicit version selection and publisher guidance

- Requirement: `cli/yank/submits-the-requested-version-selection`
- Owner: `workspace-features`
- Statement: The yank command shall require an exact version unless all available versions are explicitly selected, submit only that selection with the supplied category and message, and report the acknowledged selection without claiming that future versions were yanked.
- Class: functional
- Role: experience
- Product goals: `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `apps/cli/src/root/lifecycle/command.ts`, `apps/cli/src/root/lifecycle/command.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts) — The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.
- Source: [`packages/core/workspace-features/src/publishing/yank/submits-the-requested-version-selection.spec.ts`](../packages/core/workspace-features/src/publishing/yank/submits-the-requested-version-selection.spec.ts)

#### Quality

##### Local exporter failures cannot change the command outcome

- Requirement: `cli/local-tracing-preserves-outcomes`
- Owner: `cli`
- Statement: Local tracing shall preserve the command's output, result, and exit status when export fails, flush on normal shutdown within a bounded timeout, and perform no additional product reads to enrich traces.
- Class: quality (reliability)
- Role: experience
- Product goals: `safe-repetition`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Successful and failing Effects run through the real exporter against rejecting and stalled loopback collectors with the live clock.
- Methods: example
- Additional evidence: binary via [`apps/cli-e2e/src/binary-local-tracing.e2e.test.ts`](../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts) — Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.
- Source: [`apps/cli/src/cli-runtime/local-tracing-preserves-outcomes.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-preserves-outcomes.spec.ts)

### Goal: trustworthy-distribution

Publishing and acquiring extensions preserves integrity, provenance, and immutable accepted resolutions.

#### Functional

##### Pack authority switches are atomic member-diffed reinstalls

- Requirement: `cli/install/pack-source-switches-are-member-diffed`
- Owner: `workspace-features`
- Statement: When install resolves an accepted Pack identity from another source authority, it shall preview every member as added, removed, retained, source-changed, version-changed, or unchanged with prior and target authority evidence; apply the target manifest as one atomic graph transition; retain a dropped member that is also desired directly; and leave the prior graph unchanged when any target member cannot resolve.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, state-transition, invariant
- Derived from: `cli/install/source-switches-are-previewed-and-atomic`
- Source: [`packages/core/workspace-features/src/lifecycle/install/pack-source-switches-are-member-diffed.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/pack-source-switches-are-member-diffed.spec.ts)

##### Install records the accepted resolution in the lockfile

- Requirement: `cli/install/records-accepted-resolution`
- Owner: `workspace-features`
- Statement: When a person installs an acquirable extension, the install shall record the extension's accepted resolution, including its source and content identity, in the workspace lockfile.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Supersedes: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Additional evidence: process via [`apps/cli-e2e/src/root-install.e2e.test.ts`](../apps/cli-e2e/src/root-install.e2e.test.ts) — Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.
- Source: [`packages/core/workspace-features/src/lifecycle/install/records-accepted-resolution.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/records-accepted-resolution.spec.ts)

##### Shared Pack members come from one source authority

- Requirement: `cli/install/shared-pack-members-need-one-source-authority`
- Owner: `workspace-features`
- Statement: When install resolves a Pack that declares a member another installed Pack already holds, it shall accept the Pack when both inherit the member from one source view — the same Registry endpoint however a configured alias spells it, the same Git repository, ref, and subdirectory, or the same local directory — and shall refuse it without changing the workspace, naming every conflicting declaration, when the authorities differ, including the same member name from a different Registry endpoint. A shared member shall remain while any direct or Pack route requires it and retire only after the final route is removed.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: Each Pack is installed through the production install use case from a real local directory or a Git repository served by a throwaway daemon, so the held authority is read back from the lock the earlier install recorded rather than from an in-memory graph.
- Methods: example
- Derived from: `cli/install/pack-source-switches-are-member-diffed`
- Source: [`packages/core/workspace-features/src/lifecycle/install/packs/shared-pack-members-need-one-source-authority.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/packs/shared-pack-members-need-one-source-authority.spec.ts)

##### Installing an accepted identity from another authority is an approved source switch

- Requirement: `cli/install/source-switches-are-previewed-and-atomic`
- Owner: `workspace-features`
- Statement: When install resolves an accepted identity from another source authority, including a different HTTP index, it shall preview content equivalence at the published archive boundary, dependency and projection effects and Registry guarantees gained or lost, refuse comparison without original inherited file-selection context, refuse replacement of locally modified content, require interactive approval before atomically switching in either direction, preserve desired-state fields and restore the prior package, projections, settings and lock on publication failure.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, state-transition
- Derived from: `cli/install/preview-is-pure`, `cli/publisher-changes-require-interactive-approval`
- Source: [`packages/core/workspace-features/src/lifecycle/install/source-switches-are-previewed-and-atomic.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/source-switches-are-previewed-and-atomic.spec.ts)

##### Publication uses the explicitly selected Registry

- Requirement: `cli/publication-uses-explicit-registry-target`
- Owner: `workspace-features`
- Statement: When exactly one Registry target is supplied for publication — a configured Registry by name, or an absolute HTTP(S) URL without credentials, query or fragment — AXM shall direct the admitted publication to that Registry and refuse a target it cannot resolve without publishing anywhere.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The publish use case resolves the target against the workspace's configured sources; real file Registries distinguish configured targets; an HTTP transport fixture observes direct URL publication.
- Methods: decision-table, example
- Derived from: `apps/cli/src/root/publish/command.ts`, `apps/cli/src/root/publish/per-type-command.ts`
- Limitation: The HTTP transport fixture exercises client selection and uploads without a live Registry; server storage and remote authentication remain separately owned. Retires when: Retain explicit target selection evidence at the deployed Registry boundary.
- Source: [`packages/core/workspace-features/src/publishing/target/publication-uses-explicit-registry-target.spec.ts`](../packages/core/workspace-features/src/publishing/target/publication-uses-explicit-registry-target.spec.ts)

##### Publication refuses incomplete or unsafe archives

- Requirement: `cli/publish/archives-satisfy-distribution-contract`
- Owner: `workspace-features`
- Statement: Before uploading an extension, publish shall reject an archive that omits a required package file includes a node_modules entry or .env file, or retains a link to excluded content, identify the invalid path, and give removal guidance for unsafe entries.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/publish/command.test.ts`, `apps/cli/src/root/publish/command.ts`
- Source: [`packages/core/workspace-features/src/publishing/archive/archives-satisfy-distribution-contract.spec.ts`](../packages/core/workspace-features/src/publishing/archive/archives-satisfy-distribution-contract.spec.ts)

##### Already published versions are skipped before any preparation

- Requirement: `cli/publish/existing-versions-skip-before-preparation`
- Owner: `workspace-features`
- Statement: For every publish selection, publish shall report a selected version the Registry already has, yanked included, as a successful skip decided by that presence alone, without linting, archiving, validating, reviewing the Git source of, or comparing the content of that version, and shall prepare and upload only the selected versions the Registry lacks, where a preparation failure of any of those blocks every upload while the already published versions remain successful skips.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: decision-table, example
- Derived from: `cli/publish/existing-versions-require-explicit-policy`, `apps/cli/help/topics/publish.md`, `apps/cli/src/root/publish/command.ts`, `apps/cli/src/root/publish/per-type-command.ts`
- Supersedes: `cli/publish/existing-versions-require-explicit-policy`
- Limitation: Every example publishes into a file Registry, whose index is edited directly to stand for a yanked version or an archive built with an older encoding; a remote Registry's own version records are not exercised here. Retires when: A remote Registry fixture can report yanked versions and recorded integrity, and the rows run against it as well.
- Source: [`packages/core/workspace-features/src/publishing/preflight/existing-versions-skip-before-preparation.spec.ts`](../packages/core/workspace-features/src/publishing/preflight/existing-versions-skip-before-preparation.spec.ts)

##### Publication selects files with Git patterns and explicit ordered overrides

- Requirement: `cli/publish/ignore-patterns-have-declared-path-semantics`
- Owner: `workspace-features`
- Statement: Publish shall apply case-sensitive repository-root, ancestor, and nested .gitignore patterns to all package paths by default, use an explicit ordered include allowlist instead when supplied, apply ordered Git-style exclude rules afterward, automatically retain the type manifest unless explicitly excluded, and always omit Git administration data.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Real inherited .gitignore files establish source-root coordinates and directory kinds.
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/publish.md`
- Source: [`packages/core/workspace-features/src/publishing/archive/ignore-patterns-have-declared-path-semantics.spec.ts`](../packages/core/workspace-features/src/publishing/archive/ignore-patterns-have-declared-path-semantics.spec.ts)

##### Older unpublished versions require explicit backfill

- Requirement: `cli/publish/older-unpublished-versions-require-backfill`
- Owner: `workspace-features`
- Statement: Publish shall reject an unpublished version below the highest published semantic version unless backfill is explicitly requested, and the refusal shall offer a version bump or intentional backfill, and backfill shall permit only an unpublished version without authorizing replacement of an existing release.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example
- Derived from: `apps/cli/src/root/publish/command.ts`, `apps/cli/src/root/publish/command.test.ts`
- Source: [`packages/core/workspace-features/src/publishing/preflight/older-unpublished-versions-require-backfill.spec.ts`](../packages/core/workspace-features/src/publishing/preflight/older-unpublished-versions-require-backfill.spec.ts)

##### Publication results distinguish confirmed, failed, blocked, pending and unresolved work

- Requirement: `cli/publish/outcomes-distinguish-unresolved-uploads`
- Owner: `workspace-features`
- Statement: When publication does not confirm every selected candidate — failing in part or entirely, or being interrupted — AXM shall report each candidate according to the available evidence, retain acknowledged independent successes, block dependents of failed uploads, distinguish unattempted work from dispatched uploads with unknown outcomes, never resolve a run that confirms no publication as a success, and provide credential-free recovery for the unfinished selection.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `machine-automation`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, contract
- Derived from: `apps/cli/src/root/publish/command.test.ts`, `packages/core/workspace-features/src/publishing/settlement.test.ts`
- Limitation: How the unresolved run reads to a person — the rendered lines that name each candidate's unknown settlement and never say a publication happened — and the exit status that run leaves are the application's mapping of this outcome, not the outcome itself, so they are not observed here. Retires when: The CLI owns evidence, beside its publish view and exit mapping, that an unsettled run renders every unresolved candidate without reporting a publication and exits with the reported-problems code.
- Additional evidence: process via [`apps/cli-e2e/src/publication-timeout.e2e.test.ts`](../apps/cli-e2e/src/publication-timeout.e2e.test.ts) — The compiled CLI uses its production five-minute publication deadline over a real socket. The server commits but never answers the PUT; independent arrival and publication journals distinguish readback settlement from replay.
- Source: [`packages/core/workspace-features/src/publishing/settlement/outcomes-distinguish-unresolved-uploads.spec.ts`](../packages/core/workspace-features/src/publishing/settlement/outcomes-distinguish-unresolved-uploads.spec.ts)

##### The authoritative preflight carries only what the uploads need

- Requirement: `cli/publish/preflight-admits-only-pending-versions`
- Owner: `workspace-features`
- Statement: Publish shall ask the Registry to admit only the selected versions it would upload and the already published versions a publishing pack depends on, shall send no preflight when nothing remains to upload, and, when the Registry does not decide a preflight because of a retryable failure, shall report the pending versions with an exact publish command that retries only them.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files; a controlled HTTP port stands for the Registry so the preflight request itself is observed.
- Methods: example
- Derived from: `cli/publish/existing-versions-skip-before-preparation`, `docs/architecture/commands/publish.md`
- Assumptions: A version the Registry already has was settled as a successful skip by its presence alone, so the Registry's admission of the remaining uploads does not depend on it unless a publishing pack reads its visibility.
- Source: [`packages/core/workspace-features/src/publishing/preflight/preflight-admits-only-pending-versions.spec.ts`](../packages/core/workspace-features/src/publishing/preflight/preflight-admits-only-pending-versions.spec.ts)

##### One failed publish preflight blocks the whole selection

- Requirement: `cli/publish/preflight-blocks-the-whole-selection`
- Owner: `workspace-features`
- Statement: When any selected extension fails publish preflight, publish shall upload nothing for the selection and shall report every other publishable extension as blocked by preflight, naming the extension that failed.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example
- Derived from: `cli/publish/requires-explicit-acceptance-for-non-head-source`
- Assumptions: The Git comparison AXM performs reports added, deleted, and modified paths accurately relative to HEAD; the source-state scenario substitutes the comparison outcome rather than running Git.
- Source: [`packages/core/workspace-features/src/publishing/preflight/preflight-blocks-the-whole-selection.spec.ts`](../packages/core/workspace-features/src/publishing/preflight/preflight-blocks-the-whole-selection.spec.ts)

##### Prepared publication refuses changed bytes or file-selection policy

- Requirement: `cli/publish/prepared-distribution-is-revalidated`
- Owner: `workspace-features`
- Statement: Before the first upload, even within an enclosing observation phase, publish shall rediscover its effective file-selection inputs and rebuild the selected distribution, refuse changed source bytes or policy with no upload, and publish the exact prepared archive when both remain unchanged.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Real filesystem edits distinguish policy rediscovery from rereading only previously observed files.
- Methods: decision-table, example
- Source: [`packages/core/workspace-features/src/publishing/source-state/prepared-distribution-is-revalidated.spec.ts`](../packages/core/workspace-features/src/publishing/source-state/prepared-distribution-is-revalidated.spec.ts)

##### Publishing preserves established extension visibility

- Requirement: `cli/publish/preserves-established-visibility`
- Owner: `workspace-features`
- Statement: Publish shall apply an explicit visibility request only when establishing a new extension, preserve existing extension visibility when adding a version or skipping an already published one, and report which visibility was established or preserved.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/publish/command.test.ts`, `apps/cli/src/root/publish/command.ts`
- Source: [`packages/core/workspace-features/src/publishing/visibility/preserves-established-visibility.spec.ts`](../packages/core/workspace-features/src/publishing/visibility/preserves-established-visibility.spec.ts)

##### Publication consumes selection controls without distributing them

- Requirement: `cli/publish/publication-controls-remain-private`
- Owner: `workspace-features`
- Statement: Every publication route shall require a regular-file distribution manifest, omit publish.include and publish.exclude from it, remove an emptied publish object, preserve other metadata and source files, omit every .gitignore entry including case variants despite explicit inclusion with local omission diagnostics, and keep selection rules out of Registry request metadata while reporting sizes and integrity of the resulting archive.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Actual filesystem sources and uploaded ZIP bytes establish the distribution boundary; recorded HTTP requests establish outgoing metadata but do not prove remote Registry storage behavior.
- Methods: example, decision-table
- Assumptions: Arbitrary content references and public source repositories are outside this selection-control boundary.
- Source: [`packages/core/workspace-features/src/publishing/archive/publication-controls-remain-private.spec.ts`](../packages/core/workspace-features/src/publishing/archive/publication-controls-remain-private.spec.ts)

##### The publication gate is fixed and ignores locally relaxed lint rules

- Requirement: `cli/publish/publication-gate-is-fixed`
- Owner: `workspace-features`
- Statement: When a selected workspace-authored extension violates the fixed publication gate, publish shall block it in preview and apply alike, shall identify the violated publication condition, and shall upload nothing, regardless of any lint rule relaxed in axm.json.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: decision-table
- Derived from: `cli/publish/preview-is-pure-and-gate-is-fixed`
- Supersedes: `cli/publish/preview-is-pure-and-gate-is-fixed`
- Source: [`packages/core/workspace-features/src/publishing/lint-gate/publication-gate-is-fixed.spec.ts`](../packages/core/workspace-features/src/publishing/lint-gate/publication-gate-is-fixed.spec.ts)

##### Publish reports the Git reason when source state cannot be assessed

- Requirement: `cli/publish/reports-git-reason-when-source-assessment-fails`
- Owner: `workspace-features`
- Statement: When publish cannot assess an extension's source state against Git, whether while planning or when revalidating before upload, it shall fail the operation, upload nothing for that extension, and report the extension together with the available Git reason with credentials redacted, rather than treating the extension as outside Git, without HEAD, or matching HEAD.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example
- Derived from: `cli/publish/requires-explicit-acceptance-for-non-head-source`
- Assumptions: The Git comparison reports its failure as a typed Git operation failure whose detail names the operation and Git's reason; every scenario substitutes that failure rather than running Git.
- Source: [`packages/core/workspace-features/src/publishing/source-state/reports-git-reason-when-source-assessment-fails.spec.ts`](../packages/core/workspace-features/src/publishing/source-state/reports-git-reason-when-source-assessment-fails.spec.ts)

##### Publication reports differing workspace and consumer versions

- Requirement: `cli/publish/reports-pack-resolution-differences`
- Owner: `workspace-features`
- Statement: When an admitted authored pack has a dependency whose effective Registry version differs from the satisfying version in this workspace, publish shall report both versions and the dependency constraint as a warning with guidance for reconciling the difference, without treating that warning as a publication failure.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/publish/command.test.ts`, `apps/cli/src/root/publish/command.ts`
- Source: [`packages/core/workspace-features/src/publishing/preflight/reports-pack-resolution-differences.spec.ts`](../packages/core/workspace-features/src/publishing/preflight/reports-pack-resolution-differences.spec.ts)

##### Configured publication refuses extensions the workspace does not author

- Requirement: `cli/publish/requires-established-authorship`
- Owner: `workspace-features`
- Statement: When selecting from workspace configuration, publish shall distribute only extensions the workspace authors: an explicitly selected acquired extension shall fail with a conflict that suggests adopting it and upload nothing, while bulk publication shall report acquired entries as not authored and may publish eligible authored entries without uploading acquired entries.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: decision-table, example
- Source: [`packages/core/workspace-features/src/publishing/selection/requires-established-authorship.spec.ts`](../packages/core/workspace-features/src/publishing/selection/requires-established-authorship.spec.ts)

##### Publication requires an existing owner

- Requirement: `cli/publish/requires-existing-publish-owners`
- Owner: `workspace-features`
- Statement: Before remotely publishing a selected extension, AXM shall require its owner to exist and, when an owner is absent, reject publication without uploading and provide the organization creation route.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/publish/command.test.ts`, `apps/cli/src/root/publish/command.ts`
- Source: [`packages/core/workspace-features/src/publishing/preflight/requires-existing-publish-owners.spec.ts`](../packages/core/workspace-features/src/publishing/preflight/requires-existing-publish-owners.spec.ts)

##### Publish requires explicit acceptance when archive content differs from Git HEAD

- Requirement: `cli/publish/requires-explicit-acceptance-for-non-head-source`
- Owner: `workspace-features`
- Statement: When an extension's archive differs from Git HEAD or the repository has no HEAD, publish shall block that extension and name --accept-warnings as the required override until it is given, while an archive matching HEAD, outside Git, or differing only in excluded paths shall publish without acceptance; and each outcome shall report the comparison basis, its status, the HEAD revision when one exists, and the material differences and their count, while an outcome for an extension outside Git shall carry no source-state report.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: decision-table, example, contract
- Derived from: `cli/publish/outcomes-report-source-state`
- Supersedes: `cli/publish/outcomes-report-source-state`
- Assumptions: The Git comparison AXM performs reports added, deleted, and modified paths accurately relative to HEAD; every scenario substitutes the comparison outcome rather than running Git.
- Additional evidence: process via [`apps/cli-e2e/src/skills.e2e.test.ts`](../apps/cli-e2e/src/skills.e2e.test.ts) — Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.
- Source: [`packages/core/workspace-features/src/publishing/source-state/requires-explicit-acceptance-for-non-head-source.spec.ts`](../packages/core/workspace-features/src/publishing/source-state/requires-explicit-acceptance-for-non-head-source.spec.ts)

##### Publication respects workspace pack constraints

- Requirement: `cli/publish/respects-local-pack-constraints`
- Owner: `workspace-features`
- Statement: When an authored member selected for publication is excluded by a workspace-authored pack constraint, publish shall reject it in preview and apply, name the member and the conflicting pack constraint, and offer the repair that edits that pack's constraint, while a member version the Registry already has remains a successful skip that blocks no other upload.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/publish/command.test.ts`, `apps/cli/src/root/publish/command.ts`
- Limitation: A member constrained by an acquired pack, whose authority is the Registry rather than this workspace, is not exercised; the statement was narrowed to the authored-pack repair the examples establish. Retires when: A row selects a member constrained by an acquired pack, states the repair that refusal offers, and the statement is widened back to every pack authority.
- Source: [`packages/core/workspace-features/src/publishing/preflight/respects-local-pack-constraints.spec.ts`](../packages/core/workspace-features/src/publishing/preflight/respects-local-pack-constraints.spec.ts)

##### Publish warns when the package changelog does not cover the version

- Requirement: `cli/publish/warns-when-the-changelog-misses-the-version`
- Owner: `workspace-features`
- Statement: When an authored package being uploaded has a root CHANGELOG.md on disk, publish shall report, under both preview and apply, exactly one non-blocking archive warning when the planned archive leaves the file out, naming the next step for the rule that left it out, or the file has no entry for the manifest version, suggesting a heading at the file's own entry level, and shall report none for a --path publish, an already published version, or a package without a root CHANGELOG.md.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; a file:// Registry stands in for the remote one.
- Methods: example, decision-table
- Derived from: `apps/cli/help/topics/publish.md`, `apps/cli/help/topics/authoring.md`, `packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.spec.ts`
- Assumptions: No lint rule reports a lagging changelog, so installing a third-party package whose changelog lags its version produces no finding.
- Source: [`packages/core/workspace-features/src/publishing/publish/warns-when-the-changelog-misses-the-version.spec.ts`](../packages/core/workspace-features/src/publishing/publish/warns-when-the-changelog-misses-the-version.spec.ts)

##### Accepting a Registry extension from a different publisher needs a person's approval

- Requirement: `cli/publisher-changes-require-interactive-approval`
- Owner: `workspace-features`
- Statement: When an apply would replace an accepted Registry binding with one published under a different publisher for the same extension, every route that can make that acceptance shall report the change in preview without changing anything, shall stop as approval required naming interactive approval when no prompt can open, and shall record the new binding only after a person approves it at a prompt; an acceptance under the same publisher, or a first acceptance, shall not be treated as such a change.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/update/preview-is-pure`, `cli/install/preview-is-pure`, `cli/skills/update/preview-is-pure`
- Source: [`packages/core/workspace-features/src/lifecycle/publisher-changes-require-interactive-approval.spec.ts`](../packages/core/workspace-features/src/lifecycle/publisher-changes-require-interactive-approval.spec.ts)

##### Share prints live install and package recommendation output without writing

- Requirement: `cli/share-prints-live-install-command`
- Owner: `workspace-features`
- Statement: Share shall refuse a checkout without an origin remote and otherwise shall report origin availability and print one install command whose typed selectors identify the distributable extensions the checkout offers, and never a package it holds from another publisher, with existing skills named by their source-relative paths, without requiring AXM setup; when an ecosystem is selected, it shall emit that ecosystem's portable agent extension recommendations with their Git source pinned to the sole tag at HEAD, without writing workspace state.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The examples read real workspace files, inspect a real Git remote, and use the production repository finder while comparing the checkout before and after the query.
- Methods: example, snapshot
- Derived from: `extension-discovery/all-manifest-kinds-from-git-and-path`, `extension-discovery/workspace-sources-offer-their-authored-roots`
- Source: [`packages/core/workspace-features/src/sharing/share-workspace.spec.ts`](../packages/core/workspace-features/src/sharing/share-workspace.spec.ts)

##### Upgrade discloses the installer it resolved and the version it selected before mutating

- Requirement: `cli/upgrade/discloses-resolved-ownership-before-mutation`
- Owner: `cli`
- Statement: Upgrade shall disclose the install method it detected and the version it selected before it performs the first mutation, and shall disclose both without performing any mutation when asked for a preview.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/upgrade/ownership-precedes-release-selection`
- Source: [`apps/cli/src/root/upgrade/discloses-resolved-ownership-before-mutation.spec.ts`](../apps/cli/src/root/upgrade/discloses-resolved-ownership-before-mutation.spec.ts)

##### Exact upgrade bypasses release discovery

- Requirement: `cli/upgrade/exact-version-bypasses-discovery`
- Owner: `cli-maintenance`
- Statement: An upgrade naming a normalized stable semantic version shall derive its immutable production distribution coordinate without discovery, and shall reject leading-v, prerelease, or non-normalized versions before mutation.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/releases/exact-version-bypasses-discovery.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/releases/exact-version-bypasses-discovery.spec.ts)

##### Homebrew checks selected-version availability once

- Requirement: `cli/upgrade/homebrew-checks-availability-once`
- Owner: `cli`
- Statement: When a Homebrew-owned installation requires mutation, upgrade shall perform at most one explicit metadata refresh and one formula query, then either proceed on an exact match or stop without polling for publication.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/upgrade/installer-availability-gates-mutation`
- Source: [`apps/cli/src/root/upgrade/homebrew-checks-availability-once.spec.ts`](../apps/cli/src/root/upgrade/homebrew-checks-availability-once.spec.ts)

##### Latest upgrade uses the production release distribution

- Requirement: `cli/upgrade/latest-uses-production-distribution`
- Owner: `cli-maintenance`
- Statement: An upgrade without an exact version shall resolve and validate the stable version from one bounded request to the production release origin, derive immutable binary and checksum URLs from that version, and require no GitHub availability or package-manager publication state for release selection. DNS, connection, and TLS transport failures shall report network, while the bounded release-discovery deadline shall report timeout.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Supersedes: `cli/upgrade/latest-uses-github-release`
- Assumptions: The release workflow updates latest.txt only after verifying the complete immutable release.
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/releases/latest-uses-production-distribution.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/releases/latest-uses-production-distribution.spec.ts)

##### Script upgrades distinguish storage failures from an occupied installation

- Requirement: `cli/upgrade/reports-replacement-storage-failures`
- Owner: `cli-maintenance`
- Statement: When a script upgrade cannot inspect or acquire its installation lock, prepare its replacement, or protect, replace, or restore its executable, AXM shall report the failed operation without claiming another upgrade owns the installation, preserve the original executable when restoration succeeds, and identify a retained recovery backup when restoration fails.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production script installation stages, replaces and restores actual files in a native temporary installation; the controlled subprocess port reports versions and does not establish binary viability.
- Methods: example
- Assumptions: The filesystem reports completed operations truthfully.
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/reports-replacement-storage-failures.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/reports-replacement-storage-failures.spec.ts)

##### Unsupported upgrade routes require explicit recovery

- Requirement: `cli/upgrade/requires-a-supported-upgrade-route`
- Owner: `cli-maintenance`
- Statement: When an installation is owned by a manager that AXM cannot use for in-place upgrade, AXM shall leave that installation unchanged and report an explicit recovery route without silently delegating to another manager.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/requires-a-supported-upgrade-route.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/requires-a-supported-upgrade-route.spec.ts)

##### Script upgrade restores the original after replacement fails verification

- Requirement: `cli/upgrade/restores-original-after-failed-replacement`
- Owner: `cli-maintenance`
- Statement: When a script-owned executable has been replaced but cannot be verified as the selected version, or the operation is interrupted before completion, AXM shall restore the original executable and shall not report a successful upgrade.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production script installation stages, replaces and restores actual files in a native temporary installation; the controlled subprocess port reports versions and does not establish binary viability.
- Methods: example
- Assumptions: Filesystem restoration remains available; operating-system or storage failures that also prevent rollback require separate recovery evidence.
- Limitation: Restoration after an externally terminated replacement is witnessed in process, through the finalizer the interrupt runs, rather than at the process boundary: latest-release discovery and asset URLs are compiled constants with no environment override, so no installed-boundary run can serve a release fixture to the built executable. Retires when: The self-update capability accepts a release-origin override that a controlled run may point at a local fixture, and an installed-boundary example signals the running upgrade and observes the restored executable and exit status.
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/restores-original-after-failed-replacement.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/restores-original-after-failed-replacement.spec.ts)

##### Script upgrade verifies a download before replacing the installed executable

- Requirement: `cli/upgrade/verifies-download-before-replacement`
- Owner: `cli-maintenance`
- Statement: For a script-owned installation, AXM shall preserve the installed executable unless the selected download has exactly one valid matching checksum and reports the selected version.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production script installation stages, replaces and restores actual files in a native temporary installation; the controlled subprocess port reports versions and does not establish binary viability.
- Methods: example
- Assumptions: The controlled process port reports executable versions; native binary viability is established by installed-boundary evidence.
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/verifies-download-before-replacement.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/verifies-download-before-replacement.spec.ts)

##### Package-manager upgrade success requires observed installation evidence

- Requirement: `cli/upgrade/verifies-package-manager-upgrades`
- Owner: `cli-maintenance`
- Statement: When an owning package manager performs an upgrade, AXM shall delegate the selected version to that owner and report success only after the owning installation and the executable selected by command lookup report that version, distinguishing failed commands, unchanged versions and unavailable verification.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Open questions: The automatic Homebrew reinstall used after a successful but unchanged upgrade remains subordinate recovery logic; its exact retry policy is not an independently accepted experience obligation.
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/verifies-package-manager-upgrades.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/verifies-package-manager-upgrades.spec.ts)

##### Release verification keeps presence, identity and archive evidence independent

- Requirement: `cli/verify/evidence-levels-are-independent`
- Owner: `workspace-features`
- Statement: For each selected release, verify shall assess presence from current Registry metadata, intended identity by comparing the recorded integrity with the caller's expectation, and archive integrity through an admitted archive read against the recorded integrity, keeping an unavailable extension, a missing version, an integrity mismatch, an unreadable archive and unavailable Registry evidence distinct, and shall verify a release named more than once only once while attributing it to every request.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The production Registry client reads a native file Registry, and over a controlled HTTP Registry admits and downloads archives through the real archive cache in an isolated user home; the compiled command and a deployed Registry need separate evidence.
- Methods: example
- Limitation: The controlled HTTP Registry decides admission and serves bytes from fixtures, so whether a deployed Registry refuses or serves a given release is not observed here. Retires when: Process evidence against a Registry service records the same distinctions for a published release.
- Additional evidence: process via [`apps/cli-e2e/src/verify-published-releases.e2e.test.ts`](../apps/cli-e2e/src/verify-published-releases.e2e.test.ts) — The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.
- Source: [`packages/core/workspace-features/src/publishing/verification/evidence-levels-are-independent.spec.ts`](../packages/core/workspace-features/src/publishing/verification/evidence-levels-are-independent.spec.ts)

##### A publish result supplies the verified set and its expected integrity only

- Requirement: `cli/verify/publish-result-supplies-expectations-only`
- Owner: `workspace-features`
- Statement: When given a publish result, verify shall take the admitted publication set as its selection, each prepared archive integrity as that release's caller-supplied expectation and, when no Registry is named, the recorded Registry as the one to read, verify a release the result lists more than once only once when its entries agree, report identity as not applicable for a release the result did not prepare, carry reported status and settlement only as reported input, and refuse a document with another contract, without an admitted set, without a usable Registry or whose entries for one release disagree before any Registry request.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `machine-automation`, `safe-repetition`
- Boundary: memory; selection: per-change
- Boundary rationale: Saved documents are read from an in-memory file system and the Registry is a recording port; the production Registry client and the compiled command reading a file from disk need separate evidence.
- Methods: decision-table, example
- Open questions: Whether a publication-set item whose id disagrees with its owner, type and name should be refused is undecided.
- Additional evidence: process via [`apps/cli-e2e/src/verify-published-releases.e2e.test.ts`](../apps/cli-e2e/src/verify-published-releases.e2e.test.ts) — The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.
- Source: [`packages/core/workspace-features/src/publishing/verification/publish-result-supplies-expectations-only.spec.ts`](../packages/core/workspace-features/src/publishing/verification/publish-result-supplies-expectations-only.spec.ts)

##### Release verification passes only on complete satisfied evidence

- Requirement: `cli/verify/verdict-requires-complete-evidence`
- Owner: `workspace-features`
- Statement: Verify shall return a positive verdict only when every applicable assessment of every selected release is complete and satisfied, treat a yanked version as present, report a negative or incomplete verification as a completed result that is not ok, and fail with the existing error contract instead of a verdict when no selected release yields any Registry observation.
- Class: functional
- Role: experience
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: memory; selection: per-change
- Boundary rationale: The verdict is a pure decision over assessments, and the use case runs over a recording Registry port; the production Registry client, archive cache, process exit and envelope need separate evidence.
- Methods: decision-table, example
- Additional evidence: process via [`apps/cli-e2e/src/verify-published-releases.e2e.test.ts`](../apps/cli-e2e/src/verify-published-releases.e2e.test.ts) — The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.
- Source: [`packages/core/workspace-features/src/publishing/verification/verdict-requires-complete-evidence.spec.ts`](../packages/core/workspace-features/src/publishing/verification/verdict-requires-complete-evidence.spec.ts)

#### Quality

##### Native installers refuse a malformed checksum manifest

- Requirement: `system/installability/native-installers-refuse-malformed-checksum-manifests`
- Owner: `cli-e2e`
- Statement: When any entry of the release checksum manifest is malformed, the shell and PowerShell installers shall refuse installation without creating or replacing the installed executable, even when the selected artifact's own entry is valid.
- Class: quality (installability)
- Role: experience
- Product goals: `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The actual shell installer downloads checksum-valid artifact bytes and a manifest whose other entry is not a digest; its exit status, diagnostic, and filesystem readback establish whether installation was refused.
- Methods: example
- Limitation: The examples in this file run only the shell installer. PowerShell installer evidence comes from the bound Windows end-to-end file, which the hosted Windows lane runs under Windows PowerShell 5.1 and PowerShell 7 against malformed manifests and a CRLF manifest; verification on macOS or Linux does not execute it. Retires when: Run the PowerShell installer examples on every host that verifies this requirement.
- Additional evidence: process via [`apps/cli-e2e/src/windows/installer-downloads.windows.e2e.test.ts`](../apps/cli-e2e/src/windows/installer-downloads.windows.e2e.test.ts) — Windows PowerShell and PowerShell 7 each run the actual installer file on a Windows host against a local release server that answers server errors, a malformed manifest, or a CRLF manifest; exit status, the printed diagnostic, request counts, and readback of the install directory establish the outcome. The served artifact is a native executable that answers only --version, so product startup remains in the installed-product lane.
- Source: [`apps/cli-e2e/src/installers/native-installers-refuse-malformed-checksum-manifests.spec.ts`](../apps/cli-e2e/src/installers/native-installers-refuse-malformed-checksum-manifests.spec.ts)

#### Constraints

##### Installer availability gates upgrade mutation

- Requirement: `cli/upgrade/installer-availability-gates-mutation`
- Owner: `cli-maintenance`
- Statement: Before mutating an npm-, pnpm-, Yarn-, or Homebrew-owned installation, upgrade shall establish that the selected exact version is available through that installer; lagging, leading, unavailable, or indeterminate publication state shall leave the installation unchanged and report recovery guidance.
- Class: constraint
- Role: experience
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/installer-availability-gates-mutation.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/installer-availability-gates-mutation.spec.ts)

### Goal: workspace-intent-fidelity

Workspace state always reflects explicitly expressed intent, authority, and ownership — never inference, accident, or unauthorized adoption.

#### Functional

##### Activation preserves leaf content and realizes Pack dependency routes

- Requirement: `cli/activation-follows-desired-state`
- Owner: `workspace-features`
- Statement: When a desired leaf extension is disabled or enabled, including one reached only through a Pack, AXM shall record an activation preference that takes precedence over inherited activation, realize its resulting agent surfaces, and preserve its canonical content and accepted resolution; Pack activation shall preserve the Pack itself while realizing or withdrawing its dependency route, retiring exclusively unreachable acquired members when no retained native registrations reference their code, and retaining members reached elsewhere or needed by native references, and enabling a Pack whose member would have an effective constraint no version satisfies shall change nothing and report that conflict; enabling a Subagent with configured targets shall require at least one compatible native implementation, report unsupported targets without a role-Skill fallback, and preserve separately authored Skills; re-enabling a Skill shall restore its entry document byte for byte for every agent surface, whichever entry-document format the Skill was authored in. Activation shall preserve present acquired drift, refuse to enable it, and direct restoration through explicit install; a missing acquired Pack manifest shall not prevent unrelated activation when accepted dependencies establish its graph.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/activation-lifecycle.e2e.test.ts`](../apps/cli-e2e/src/activation-lifecycle.e2e.test.ts) — Drives every catalog extension type — including the mcp-server and pack types that cannot be sourced from a local package in memory — through authored creation, disable, enable, and uninstall in the real CLI process, proving preview purity, preview/apply agreement, native agent files, and lint-clean workspace state after each phase, and projects one MCP server's activation into every configured agent's native configuration.
- Source: [`packages/core/workspace-features/src/lifecycle/activation/activation-follows-desired-state.spec.ts`](../packages/core/workspace-features/src/lifecycle/activation/activation-follows-desired-state.spec.ts)

##### The agent option configures workspace membership or filters inspection

- Requirement: `cli/agent-selection-is-membership-or-filter`
- Owner: `cli`
- Statement: A command shall accept the agent option only to choose the workspace's configured agents or to filter read-only inspection, shall reject an unsupported identifier supplied through that option before any work begins, and shall not use that option to narrow the agents for one extension. Subagent inspection shall reject combining the agent filter with target rendering.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Derived from: `axm init --agent`, `axm install --agent`, `axm list --agent`, `axm skills list --agent`, `axm subagents list --agent`, `cli/sync/realizes-desired-state`, `cli/agents/membership-changes-realize-affected-outputs`
- Assumptions: The agent catalog shipped with the CLI is the only source of supported agent identifiers, so an identifier outside it can be refused without consulting the workspace.
- Additional evidence: process via [`apps/cli-e2e/src/typed-inspection-agent-filters.e2e.test.ts`](../apps/cli-e2e/src/typed-inspection-agent-filters.e2e.test.ts) — Runs the real subagent show parser and runtime to prove inspection filters cannot be combined with rendering, and that the usage error precedes workspace validation without writes.
- Source: [`apps/cli/src/cli-flags/agent-selection-is-membership-or-filter.spec.ts`](../apps/cli/src/cli-flags/agent-selection-is-membership-or-filter.spec.ts)

##### Agent inventory distinguishes configuration from detection

- Requirement: `cli/agents/list/reports-configured-detected-and-available-agents`
- Owner: `workspace-features`
- Statement: When a person lists coding agents, AXM shall distinguish configured membership from project and workstation evidence, identify their catalog lifecycle using the published lifecycle vocabulary, report instruction health from the shared instruction-status vocabulary or manual management for configured agents and null for unconfigured agents, show their union by default, and restrict the results to detected agents or include every catalog agent and distinguish configurable from hosted agents when the respective selection is requested; combined filters shall show detected agents from the whole catalog. Shared Google customization files alone shall not establish the presence of any particular Google client.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `packages/core/workspace-features/src/configuration/membership/configure-agents.ts`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts`](../apps/cli-e2e/src/workspace-agent-selection.e2e.test.ts) — Native agent detection, filtered answers and membership configuration are observed in the disposable selected workspace.
- Source: [`packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.spec.ts`](../packages/core/workspace-features/src/configuration/membership/reports-configured-detected-and-available-agents.spec.ts)

##### Removing a coding agent never removes agent-native content without AXM ownership proof

- Requirement: `cli/agents/remove/preserves-unowned-agent-content`
- Owner: `cli`
- Statement: When a coding agent is removed from the workspace, AXM shall remove only agent-native content it can prove it owns and shall leave hand-authored content in the same agent directory untouched.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Ownership is proven by what a real agent directory entry is — a link into a canonical root, or a hand-authored file that is neither — so the evidence is the directory itself before and after the removal.
- Methods: example
- Derived from: `cli/agents/membership-changes-realize-affected-outputs`
- Supersedes: `cli/agents/membership-changes-realize-affected-outputs`
- Additional evidence: process via [`apps/cli-e2e/src/agent-membership.e2e.test.ts`](../apps/cli-e2e/src/agent-membership.e2e.test.ts) — Runs the built CLI end to end so agent membership preview, apply, and removal prove exit codes, JSON envelopes on stdout, per-agent artifacts on disk, and preserved user-authored native files that in-memory execution cannot observe.
- Source: [`apps/cli/src/root/agents/preserves-unowned-agent-content.spec.ts`](../apps/cli/src/root/agents/preserves-unowned-agent-content.spec.ts)

##### Selected checks include their required contributors

- Requirement: `cli/check/includes-required-contributors`
- Owner: `workspace-features`
- Statement: A selected local check shall include declared pack members and contributors connected through shared semantic output or package units, preserve their inclusion reasons, retain incomplete membership evidence, and exclude unrelated subjects.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Scope expansion consumes authoritative graph and contributor observations; native ownership resolution and discovery completeness require separate platform evidence.
- Methods: example
- Source: [`packages/core/workspace-features/src/inspection/check/includes-required-contributors.spec.ts`](../packages/core/workspace-features/src/inspection/check/includes-required-contributors.spec.ts)

##### Local checks and inspection identify inline MCP connections

- Requirement: `cli/check/inline-connection-evidence`
- Owner: `cli`
- Statement: Check shall count local MCP connections separately from extensions. Show shall identify the editing location and agent configuration status of an inline connection without presenting package content, version or lockfile fields.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Local checks observe native agent configuration and render inspection evidence from a temporary project.
- Methods: example
- Derived from: `cli/mcps/list/local-name-source-and-resolution-are-distinct`
- Source: [`apps/cli/src/root/check/inline-connection-evidence.spec.ts`](../apps/cli/src/root/check/inline-connection-evidence.spec.ts)

##### Local check evidence follows package and contributor authority

- Requirement: `cli/check/local-evidence-matches-authority`
- Owner: `workspace-features`
- Statement: Local checks shall recognize readable portable SKILL.md content without requiring an AXM manifest, join shared-output contributors to their unambiguous desired package identities across workspace and acquired authorities, and exclude unrelated directories that have no package manifest. A configured package whose content is missing shall remain incomplete. Catalog advisories about shared reader roots shall not reduce otherwise complete observation coverage.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production installation, inspection and checks share native temporary workspaces and a deterministic file Registry.
- Methods: example
- Derived from: `cli/check/includes-required-contributors`, `cli/check/verdict-requires-complete-selected-evidence`
- Source: [`packages/core/workspace-features/src/inspection/check/local-evidence-matches-authority.spec.ts`](../packages/core/workspace-features/src/inspection/check/local-evidence-matches-authority.spec.ts)

##### Local materialization assessment does not acquire missing content

- Requirement: `cli/check/local-materialization-does-not-acquire`
- Owner: `workspace-features`
- Statement: Local materialization assessment shall retain unavailable selected source evidence as unassessed without fetching content or applying planned changes, and a subsequent invocation shall observe newly available local content.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production planning reads a native temporary workspace; independent file snapshots establish preservation and a source-provider guard refuses acquisition. This does not establish whole-process network silence.
- Methods: example
- Source: [`packages/core/workspace-features/src/sync/local-materialization-does-not-acquire.spec.ts`](../packages/core/workspace-features/src/sync/local-materialization-does-not-acquire.spec.ts)

##### Commands use the selected working directory

- Requirement: `cli/commands-use-selected-directory`
- Owner: `cli-e2e`
- Statement: AXM shall execute workspace commands in the directory selected by --directory or -C, including when that selection is a symbolic link, and shall use the launch directory when no directory is selected. Suggested commands for unresolved local selections shall address the same working directory and extension type.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI parses global arguments and selects its execution directory before composing workspace services; a real process establishes the selected filesystem boundary.
- Methods: example, decision-table
- Derived from: `apps/cli-e2e/src/directory.e2e.test.ts`, `apps/cli/help/topics/basic-usage.md`
- Open questions: Should repeated or empty directory options be rejected or have an explicit selection policy?
- Additional evidence: process via [`apps/cli-e2e/src/local-inspection.e2e.test.ts`](../apps/cli-e2e/src/local-inspection.e2e.test.ts) — The assembled CLI parses root and typed selectors in the chosen directory, returns equal full documents, and reports completed-query process exits for a conflict and a partial batch containing an exact miss.
- Source: [`apps/cli-e2e/src/commands-use-selected-directory.spec.ts`](../apps/cli-e2e/src/commands-use-selected-directory.spec.ts)

##### Advance approval is offered only where it settles one documented decision

- Requirement: `cli/confirmation-flags-have-a-supported-purpose`
- Owner: `cli`
- Statement: A command shall accept the advance-approval flag only when it documents the one confirmation that flag settles, an invocation carrying the flag shall change that command's outcome exactly as documented, and every other command shall reject the flag and its short spelling before any work begins.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: contract, example
- Derived from: `cli/demote/preview-is-pure`, `cli/setup/unattended-apply-requires-explicit-intent`, `cli/login/preapproval-requests-new-sign-in`
- Source: [`apps/cli/src/root/shared/confirmation-flags-have-a-supported-purpose.spec.ts`](../apps/cli/src/root/shared/confirmation-flags-have-a-supported-purpose.spec.ts)

##### A person is asked to confirm only when the plan carries a risk worth confirming

- Requirement: `cli/confirmation-is-required-only-for-actionable-risk`
- Owner: `workspace-kernel`
- Statement: An apply whose plan carries no confirmable risk shall proceed without asking, an apply with nothing to do shall finish without asking, and an apply whose plan carries a confirmable risk shall ask when a prompt can open, honor a declined answer by changing nothing, and stop as approval required when no prompt can open.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Boundary rationale: Whether a confirmation opens is decided by the execution resolution over a prepared candidate's risk conditions; no process or filesystem fact is involved.
- Methods: example
- Derived from: `cli/machine-mode-never-prompts`, `cli/preview-does-not-consume-approval`
- Assumptions: That a real plan carries the confirmable `replace-workspace-authority` risk is witnessed by cli/demote/preview-is-pure at the owning feature; this specification owns only what the resolution does with such a risk.
- Source: [`packages/core/workspace-kernel/src/planning/plan/confirmation-is-required-only-for-actionable-risk.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/confirmation-is-required-only-for-actionable-risk.spec.ts)

##### Credentials stay within their Registry origin

- Requirement: `cli/credentials-stay-with-their-registry`
- Owner: `registry-access`
- Statement: When authenticating a Registry request, AXM shall present ambient tokens only to the Registry the settings select as the default and otherwise a credential saved under the request's Registry origin or none, shall treat equivalent spellings of one origin as one Registry and any other scheme, host, or port as another, shall make the same decision for request authorization and publication preflight, and shall refuse a Registry redirect rather than send the request on.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-access/src/credentials/token-resolution.ts`, `packages/supporting/registry-access/src/credentials/credential-key.ts`, `packages/supporting/registry-access/src/adapters/request-authorization.ts`
- Source: [`packages/supporting/registry-access/src/credentials/credentials-stay-with-their-registry.spec.ts`](../packages/supporting/registry-access/src/credentials/credentials-stay-with-their-registry.spec.ts)

##### Override flags bypass only the one policy they name

- Requirement: `cli/force-bypasses-only-named-policies`
- Owner: `cli`
- Statement: No command shall expose a bare --force flag; every override flag a command exposes shall name in its help text the one policy it bypasses, and a request carrying that flag shall bypass that policy while remaining subject to every other policy.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: contract, decision-table
- Source: [`apps/cli/src/cli-flags/force-bypasses-only-named-policies.spec.ts`](../apps/cli/src/cli-flags/force-bypasses-only-named-policies.spec.ts)

##### Projection help points to an editable source or to the fork command

- Requirement: `cli/help/projection-guidance-names-fork-or-source`
- Owner: `cli`
- Statement: AXM help for generated projections shall direct edits to the source of a workspace-authored extension and, for an acquired extension, shall mark its content immutable and point to axm fork, because projected files carry no guidance of their own.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`, `knowledge-access`
- Boundary: memory; selection: per-change
- Boundary rationale: The guidance a person reads is the bundled help topic text; reading that text directly shows exactly what the operator sees, without rendering a projection.
- Methods: example
- Source: [`apps/cli/src/root/help/projection-guidance-names-fork-or-source.spec.ts`](../apps/cli/src/root/help/projection-guidance-names-fork-or-source.spec.ts)

##### Hook extension configuration changes consumer values without acquiring another package

- Requirement: `cli/hooks/configure/preserves-acquisition-and-package-content`
- Owner: `workspace-features`
- Statement: When a person configures an installed hook extension after satisfying applicable execution-review and current-access requirements, AXM shall validate and replace consumer values, reconcile active native registrations, preserve immutable package content and accepted resolution, retain disabled state and source-less Pack membership, and refuse stale or unowned packages without changing workspace state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Real native files and package archives demonstrate preserved content, registration replacement, and source ownership.
- Methods: example, decision-table
- Derived from: `extensions/hooks/resolve-typed-consumer-configuration`, `workspace/acknowledge-external-execution`, `workspace/recheck-registry-exposure`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts) — The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.
- Source: [`packages/core/workspace-features/src/configuration/hooks/configuration-preserves-acquisition.spec.ts`](../packages/core/workspace-features/src/configuration/hooks/configuration-preserves-acquisition.spec.ts)

##### An unchanged install request applies the plan shown in its preview

- Requirement: `cli/install/apply-realizes-the-previewed-closure`
- Owner: `workspace-features`
- Statement: When an install preview is followed by an apply of the same request against an unchanged workspace, the install shall realize exactly the closure the preview described, committing the same plan candidate and the same units, and the described extension shall be present in the workspace afterwards; if material workspace state changes after preparation, apply shall reject the stale candidate without overwriting the intervening change, including warm no-op installs.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Derived from: `cli/install/preview-is-pure`
- Open questions: The install preview lists the closure's units and plan candidate but no artifact paths or target surfaces, while the apply lists both; whether a preview should describe target surfaces, as skill and subagent creation do, is unresolved, so this specification requires agreement on the plan candidate and unit set only.
- Source: [`packages/core/workspace-features/src/lifecycle/install/apply-realizes-the-previewed-closure.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/apply-realizes-the-previewed-closure.spec.ts)

##### Install rejects a source it cannot install without changing the workspace

- Requirement: `cli/install/non-installable-sources-do-not-mutate`
- Owner: `workspace-features`
- Statement: An install from a bare name, an unknown extension type or a missing or empty local path shall fail without changing the workspace, identify an unmatched local path and give guidance distinguishing absence from a lack of matching extensions.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: property, example
- Open questions: Whether an unknown extension type in a registry name fails as usage guidance or as not found is undecided; the scenario accepts either outcome.
- Source: [`packages/core/workspace-features/src/lifecycle/install/non-installable-sources-do-not-mutate.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/non-installable-sources-do-not-mutate.spec.ts)

##### Pack transitions withdraw the members their target manifest drops

- Requirement: `cli/install/pack-transitions-withdraw-dropped-members`
- Owner: `workspace-features`
- Statement: When install, a targeted update, or a configured update moves a Pack to a manifest that no longer requires a member no other desired route reaches, AXM shall withdraw that member in the same atomic transition as uninstalling the Pack would, removing its accepted resolution, acquired package, and owned file outputs so the workspace matches a fresh installation of the target intent and reporting it as a removed member, retaining native MCP and Hook registrations and refusing before any write while a retained registration runs the member's package code, and shall keep a member a direct declaration or another Pack still requires.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services and a file Registry execute over native temporary directories; examples compare the advanced workspace's files, links and accepted resolutions with a fresh installation of the same intent.
- Methods: example, state-transition
- Derived from: `cli/install/pack-source-switches-are-member-diffed`, `cli/uninstall/reports-removed-and-retained-state`
- Open questions: Should a Pack transition that drops a Hook whose retained registration runs package code retain that package and its accepted resolution until the registration is withdrawn, as sync does, instead of refusing as Pack uninstall does?; Two dropped MCP connections that share one source closure each see the other in the prior graph, so both retain the shared package and accepted resolution for a later sync to retire.
- Source: [`packages/core/workspace-features/src/lifecycle/install/packs/pack-transitions-withdraw-dropped-members.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/packs/pack-transitions-withdraw-dropped-members.spec.ts)

##### Install leaves unrelated configuration and unowned content untouched

- Requirement: `cli/install/preserves-unrelated-and-unowned-state`
- Owner: `workspace-features`
- Statement: When an extension is installed, the install shall leave hand-authored content in agent directories and unrelated project files byte-for-byte intact and shall preserve every unrelated setting while adding the new declaration.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/install/preserves-unrelated-and-unowned-state.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/preserves-unrelated-and-unowned-state.spec.ts)

##### Install records the extension as directly desired workspace configuration

- Requirement: `cli/install/records-direct-intent`
- Owner: `workspace-features`
- Statement: When a person installs an acquirable extension, the install shall record it in workspace settings as directly desired configuration; when an explicitly requested Pack's accepted member resolution no longer satisfies that member's effective constraint, the install shall change nothing and report the mismatch with every contributor, in the words sync states that fact, and the update route that accepts a satisfying resolution.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Derived from: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Supersedes: `cli/install/direct-intent-recorded-and-realized`, `cli/every-type-completes-the-shared-lifecycle`
- Additional evidence: process via [`apps/cli-e2e/src/root-install.e2e.test.ts`](../apps/cli-e2e/src/root-install.e2e.test.ts) — Runs the real CLI process against the built artifact, proving argv parsing, registry acquisition, exit codes, and on-disk workspace state that in-memory execution cannot observe.
- Source: [`packages/core/workspace-features/src/lifecycle/install/records-direct-intent.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/records-direct-intent.spec.ts)

##### An unversioned source does not grant an explicit-version exception

- Requirement: `cli/install/unversioned-sources-follow-release-age`
- Owner: `workspace-features`
- Statement: Installing an unversioned Registry source shall select an eligible release under the configured minimum release age for every extension type, refuse when no release is eligible, and preserve holdback evidence when an older release is selected. The one-run release-age override shall permit the younger release and report it as a proposed admission in preview. Preparation shall not change durable workspace state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: decision-table, example
- Derived from: `cli/policy-overrides-reach-every-blocked-command`
- Source: [`packages/core/workspace-features/src/lifecycle/install/unversioned-sources-follow-release-age.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/unversioned-sources-follow-release-age.spec.ts)

##### Installed extensions, coding agents, and instruction files stay in the selected scope

- Requirement: `cli/installed-state-stays-in-selected-scope`
- Owner: `cli-e2e`
- Statement: Installed-extension operations, coding-agent configured membership and membership changes, and instruction-file inspection, enablement, and disablement shall use the selected project or user workspace and its native files for workspace results, suggested actions, and changes, default to project scope when no workspace scope is selected, name only selected-scope native files in any permission guidance they emit, and preserve the other scope's workspace and native files.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: process; selection: per-change
- Boundary rationale: Separate built CLI invocations establish explicit and default workspace scope through the registered commands, observe persisted extension state, agent membership, and instruction-file settings, and read actual project-versus-home native output content.
- Methods: decision-table, example
- Derived from: `apps/cli/src/root/scope-contract.ts`, `apps/cli/src/root/agents/list.ts`, `apps/cli/src/root/agents/add.ts`, `apps/cli/src/root/agents/remove.ts`, `apps/cli/src/root/instructions.ts`, `docs/architecture/workspace/agents.md`, `docs/architecture/workspace/instruction-files.md`, `apps/cli-e2e/src/scope-consistency.e2e.test.ts`, `apps/cli-e2e/src/activation-lifecycle.e2e.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/scope-consistency.e2e.test.ts`](../apps/cli-e2e/src/scope-consistency.e2e.test.ts) — Runs Pack install, show, lint and unpack in a populated user workspace and verifies that the populated project workspace and native projections remain byte-identical.
- Source: [`apps/cli-e2e/src/installed-state-stays-in-selected-scope.spec.ts`](../apps/cli-e2e/src/installed-state-stays-in-selected-scope.spec.ts)

##### Instruction region adoption records the planned region as current

- Requirement: `cli/instructions/adopt/records-current-projection`
- Owner: `workspace-features`
- Statement: When explicitly asked to adopt the Rules or Knowledge region of the instruction file the selected scope's settings plan, AXM shall record that region's current generation and the digest of its body as found in the lockfile, so later reconciliation treats it as current, without changing the instruction file, desired settings, canonical sources or accepted resolutions. An absent or malformed region, a region in any other file, a region without accepted source authority, and a region or authority that changed after planning shall be refused without mutation; ordinary sync shall not adopt.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Exact instruction bytes, the persisted lockfile, and stale file observations require a real temporary filesystem.
- Methods: example, decision-table
- Derived from: `workspace/projections/native-regions-follow-planned-target`
- Supersedes: `cli/instructions/adopt/records-exact-scoped-authority`
- Source: [`packages/core/workspace-features/src/configuration/instructions/records-current-projection.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/records-current-projection.spec.ts)

##### Disabling instruction-file management removes only what AXM owns

- Requirement: `cli/instructions/disable/removes-only-owned-aliases`
- Owner: `workspace-features`
- Statement: When instruction-file management is disabled, AXM shall record the choice in axm.json and remove only the alias files and ignore regions it owns, and shall preserve authored instruction content and unrelated ignore entries. A copy is removed only when its bytes are what AXM last recorded writing or the current source; a copy modified since then is retained and reported unless modified copies are explicitly discarded, and the recorded projection rows are withdrawn either way.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/instructions/management-is-explicit`
- Supersedes: `cli/instructions/management-is-explicit`
- Open questions: When a configured alias path contains an unowned human file, current disable refuses the whole operation; decide whether disabling should preserve that file and still record disabled management. The current preservation promise does not independently choose that policy.
- Source: [`packages/core/workspace-features/src/configuration/instructions/removes-only-owned-aliases.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/removes-only-owned-aliases.spec.ts)

##### Enabling instruction-file management records the explicit choice and reconciles aliases together

- Requirement: `cli/instructions/enable/records-choice-and-reconciles-aliases`
- Owner: `workspace-features`
- Statement: When instruction-file management is enabled, AXM shall record the explicit choice and its source file in axm.json and shall reconcile the alias files and ignore regions it owns in the same operation. Without source, alias, recorded projection, or real contribution evidence, enabled management shall remain settled without creating empty sources, aliases, or alias-only ignore entries. The first real source content or eligible Rule/Knowledge contribution shall reconcile required aliases in the same operation. An alias copy is byte-identical to its source. A differing file at an alias path that AXM has no record of writing blocks the operation unless replacing unrecorded files is explicitly requested.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/instructions/management-is-explicit`, `cli/mutations-are-closure-atomic`, `cli/invalid-ownership-markers-block-reconciliation`
- Supersedes: `cli/instructions/management-is-explicit`
- Additional evidence: process via [`apps/cli-e2e/src/instructions-file-options.e2e.test.ts`](../apps/cli-e2e/src/instructions-file-options.e2e.test.ts) — The installed parser selects an authored file and gitignore policy, and the disk witness compares the requested source, aliases, settings and ignore region before and after preview and apply.
- Source: [`packages/core/workspace-features/src/configuration/instructions/records-choice-and-reconciles-aliases.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/records-choice-and-reconciles-aliases.spec.ts)

##### Instruction-file status is inspected without changing workspace state

- Requirement: `cli/instructions/status-reports-without-changing-state`
- Owner: `workspace-features`
- Statement: When instruction-file management status is inspected, AXM shall report whether management is enabled and, when it is, the source file and the managed target for each configured agent together with stale owned aliases, and shall not change settings or instruction files. Enabled management with no source, relevant alias, recorded projection, or contribution evidence shall be settled without missing-source findings; actual missing required sources remain diagnostic.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/instructions/management-is-explicit`
- Supersedes: `cli/instructions/management-is-explicit`
- Source: [`packages/core/workspace-features/src/configuration/instructions/status-reports-without-changing-state.spec.ts`](../packages/core/workspace-features/src/configuration/instructions/status-reports-without-changing-state.spec.ts)

##### Malformed region fences block reconciliation

- Requirement: `cli/invalid-ownership-markers-block-reconciliation`
- Owner: `workspace-features`
- Statement: When the planned instruction file carries duplicate, nested, interleaved or unpaired fences of a region AXM writes, reconciliation shall report a blocked outcome and shall not alter any file. A fence whose name is outside AXM's region vocabulary shall not block reconciliation and shall be left untouched.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example, decision-table
- Derived from: `cli/projection-currency-follows-state-authority`
- Limitation: The statement does not carry the lint half of the rule — that a workspace lint run reports malformed fences as `workspace/projection-ownership-valid` and leaves the document untouched. A reconciliation specification cannot witness a peer feature's finding, and no ordinary test in `@agentxm/workspace-features/linting` exercises that rule against malformed fences yet; the rule's identity and severity are meanwhile owned by cli/lint/catalog-is-complete and lint's no-mutation obligation by cli/lint/reports-facts-without-mutation. Retires when: `@agentxm/workspace-features/linting` carries an ordinary test that runs the real workspace lint over a document with malformed region fences and asserts the `workspace/projection-ownership-valid` finding with the document unchanged.
- Source: [`packages/core/workspace-features/src/sync/invalid-ownership-markers-block-reconciliation.spec.ts`](../packages/core/workspace-features/src/sync/invalid-ownership-markers-block-reconciliation.spec.ts)

##### Invalid workspace settings or lockfiles block workspace operations

- Requirement: `cli/invalid-workspace-state-gates-operations`
- Owner: `workspace-kernel`
- Statement: When a present project or user settings file, or a present workspace lockfile in the selected scope, is malformed, schema-invalid, unreadable, or of an unsupported version, operations that read or change workspace state, including diagnosis and preview, shall stop before workspace work begins with an error naming the file, the observed fault, and a non-destructive recovery route, classified as a validation error when the content is wrong or of an unsupported version and as an unavailable error when the file cannot be read, and shall change no workspace state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The gate is the construction of the workspace records themselves: every operation reads them first, so the typed refusal and the untouched files on disk are the decisive evidence.
- Methods: decision-table, example
- Derived from: `cli/settings-validity-gates-operations`, `cli/workspace-lockfile-rejections-name-state-and-recovery`, `cli/lockfile-version-errors-expose-structured-problem`, `apps/cli/src/root/invalid-workspace-state-gates-operations.test.ts`
- Supersedes: `cli/settings-validity-gates-operations`, `cli/workspace-lockfile-rejections-name-state-and-recovery`, `cli/lockfile-version-errors-expose-structured-problem`
- Additional evidence: process via [`apps/cli-e2e/src/skills.e2e.test.ts`](../apps/cli-e2e/src/skills.e2e.test.ts) — Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts`](../apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts) — Proves the shipped command wiring emits exit 9 and one structured error document, refuses a newer axm.lock with upgrade guidance without changing project bytes, and preserves typed tool values through an install while rejecting an unrepresentable value without overwriting prior bytes.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-settings-validity.e2e.test.ts`](../apps/cli-e2e/src/workspace-settings-validity.e2e.test.ts) — Proves at the real process boundary what the in-memory harness cannot: the shipped command wiring routes sampled settings-writing command families through the settings gate without changing workspace or user state, machine stdout stays a valid document separated from stderr diagnostics, and exit codes are nonzero.
- Source: [`packages/core/workspace-kernel/src/reconciliation/invalid-workspace-state-gates-operations.spec.ts`](../packages/core/workspace-kernel/src/reconciliation/invalid-workspace-state-gates-operations.spec.ts)

##### Local inventories can run before setup

- Requirement: `cli/inventories-can-run-before-setup`
- Owner: `workspace-features`
- Statement: When listing local extensions before workspace setup, AXM shall report detected entries or an empty inventory without requiring or creating workspace settings and resolution state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example
- Derived from: `apps/cli/src/root/skills/list.test.ts`, `packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`, `packages/core/workspace-features/src/inspection/type-list/type-lists.ts`
- Additional evidence: process via [`apps/cli-e2e/src/skills.e2e.test.ts`](../apps/cli-e2e/src/skills.e2e.test.ts) — Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.
- Source: [`packages/core/workspace-features/src/inspection/inventories-can-run-before-setup.spec.ts`](../packages/core/workspace-features/src/inspection/inventories-can-run-before-setup.spec.ts)

##### Lint holds a declared official AXM skill to compatibility

- Requirement: `cli/lint/declared-official-skill-must-be-compatible`
- Owner: `workspace-features`
- Statement: When the workspace declares the official AXM skill, lint shall judge only the package its desired and accepted state select, report a compatibility error and fail when that package is missing, incompatible, skewed, authored, or unreadable, and report clean and succeed when that package and the CLI satisfy its declared bounded compatibility range, including prerelease versions within that range; another copy of the skill elsewhere on disk shall neither rescue nor fail the selected package.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Each state is a declaration plus a canonical package on a real workspace directory, evaluated against a pinned CLI release; the built executable adjudicates nothing this rule decides.
- Methods: decision-table
- Derived from: `cli/lint/official-skill-findings-follow-declared-intent`, `apps/cli/help/topics/upgrade.md`, `apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts`
- Supersedes: `cli/lint/official-skill-findings-follow-declared-intent`
- Additional evidence: process via [`apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts`](../apps/cli-e2e/src/lint/startup-check-does-not-hide-findings.e2e.test.ts) — Only a real CLI invocation composes the startup update check alongside the lint path, so only a process can show that disabling the check leaves the local compatibility finding in place.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/declared-official-skill-must-be-compatible.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/declared-official-skill-must-be-compatible.spec.ts)

##### Lint reports an undeclared official AXM skill as informational

- Requirement: `cli/lint/undeclared-official-skill-is-informational`
- Owner: `workspace-features`
- Statement: When the workspace does not declare the official AXM skill, lint shall report one informational finding for the declared-skill rule, shall report no compatibility finding or compatibility result, and shall succeed; official-skill content that happens to be on disk, or another owner's skill named axm, shall not change that.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The rule reads a declaration and a canonical package off a real workspace directory; nothing about it needs a process.
- Methods: decision-table
- Derived from: `cli/lint/official-skill-findings-follow-declared-intent`
- Supersedes: `cli/lint/official-skill-findings-follow-declared-intent`
- Additional evidence: process via [`apps/cli-e2e/src/lint.e2e.test.ts`](../apps/cli-e2e/src/lint.e2e.test.ts) — Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/undeclared-official-skill-is-informational.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/undeclared-official-skill-is-informational.spec.ts)

##### Update listings use each installation’s recorded Registry

- Requirement: `cli/list/assesses-updates-through-recorded-registry`
- Owner: `workspace-features`
- Statement: When listing outdated extensions, AXM shall assess installed extensions, including disabled installations, against their recorded Registry metadata using the same effective direct and Pack constraints, withdrawal rules and configured age policy as update, reporting newer selectable versions as available and newer matching releases withheld by age with their eligibility time, without acquiring content or mutating the workspace.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example, decision-table
- Derived from: `cli/update/advances-resolution-within-intent`, `source-resolution/minimum-release-age-withholds-unaged-releases`
- Additional evidence: process via [`apps/cli-e2e/src/http-registry.e2e.test.ts`](../apps/cli-e2e/src/http-registry.e2e.test.ts) — Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.
- Source: [`packages/core/workspace-features/src/inspection/extension-list/assesses-updates-through-recorded-registry.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/assesses-updates-through-recorded-registry.spec.ts)

##### List classifies content desired state does not explain

- Requirement: `cli/list/classifies-unexplained-content`
- Owner: `workspace-features`
- Statement: When listing extensions, AXM shall classify each detected extension that desired state does not explain as leftover when accepted metadata proves it is installed in the install root and is not configured, undeclared when it is authored in its standard authoring folder and is not declared, or unmanaged when it is native agent content, and update and deprecation assessments shall report leftover and undeclared extensions as not applicable.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example
- Derived from: `cli/list/reports-the-cross-type-inventory`, `packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`, `packages/core/workspace-kernel/src/workspace-state/observed/extensions/inventory.ts`
- Source: [`packages/core/workspace-features/src/inspection/extension-list/classifies-unexplained-content.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/classifies-unexplained-content.spec.ts)

##### Lifecycle listings distinguish archival and deprecation and combine them as a union

- Requirement: `cli/list/filters-registry-lifecycle`
- Owner: `workspace-features`
- Statement: An explicitly requested archived or deprecated listing shall select installations carrying the corresponding Registry metadata, the combined lifecycle listing shall return each installation matching either status once, and every matching row shall preserve separate archival and deprecation metadata including available replacement guidance, without mutating the workspace.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inventory and Registry decoding inspect a temporary workspace through a recorded Registry port; a decision table covers independent and overlapping lifecycle states and verifies the workspace remains unchanged.
- Methods: decision-table
- Derived from: `cli/list/reports-deprecation-guidance`, `cli/list/ordinary-inventory-is-local`
- Additional evidence: process via [`apps/cli-e2e/src/list-lifecycle.e2e.test.ts`](../apps/cli-e2e/src/list-lifecycle.e2e.test.ts) — The built CLI publishes and installs fixture packages in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.
- Source: [`packages/core/workspace-features/src/inspection/extension-list/filters-registry-lifecycle.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/filters-registry-lifecycle.spec.ts)

##### Human inventories report local state without assessment columns

- Requirement: `cli/list/human-inventory-reports-local-state`
- Owner: `cli`
- Statement: When an ordinary inventory is rendered for a person, AXM shall omit unrequested native-inspection columns and remote Assessment and Guidance columns while retaining local missing or leftover diagnostics.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The production inventory handler reads native workspace state and emits human output through recording streams.
- Methods: example
- Derived from: `cli/list/ordinary-inventory-is-local`, `apps/cli/src/root/list/command.ts`
- Supersedes: `cli/list/human-inventory-points-to-deprecation-guidance`
- Source: [`apps/cli/src/root/list/human-inventory-reports-local-state.spec.ts`](../apps/cli/src/root/list/human-inventory-reports-local-state.spec.ts)

##### The inventory separates management from operational status

- Requirement: `cli/list/human-inventory-states-each-row`
- Owner: `cli`
- Statement: Root and type-specific human inventories shall open with the selection count and shared agent display names, grouping by type when listing multiple types. They shall retain full extension identities and type-specific details. Count local MCP connections separately from extension rows, identify inline-only connection groups, and place inline connections outside direct installs when grouping by pack. A disabled inline connection may be absent without a missing package warning. Styled inventories shall emphasize each type heading once, subdue group counts, identifier prefixes and management details, and omit icons that would stand alone above a pack reference. A type or agent selection with no matches shall name the selection and offer a broader inventory, while an uninitialized project shall offer initialization. Management shall name the contributing pack, qualifying ambiguous names by publisher, retaining direct declarations and summarizing additional packs as +N until expanded with --verbose. Pack rows shall show active member counts or identify unknown counts. With --by-pack, AXM shall group members under each contributing pack, separate direct-only declarations, and count shared items once in the summary. Each row shall identify management separately from missing, unknown, disabled or unexpected installations. Unknown presence alone shall neither count as detected drift nor prompt a repair. A table with no such exceptions shall omit Status. Ordinary source labels shall name the registry without repeating the identity except where a local MCP connection must identify its source. Verbose output shall recover optional details hidden by terminal width. AXM shall offer bundled recovery for the missing bundled AXM skill and axm lint for other local problems it explains. An unpinned GitHub source may show its repository when the extension name identifies its subpath. Verbose output shall retain the complete locator.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The list view is a pure function of the inventory document, so the rendered document decides the obligation in memory.
- Methods: example
- Derived from: `cli/list/human-inventory-reports-local-state`
- Source: [`apps/cli/src/root/list/human-inventory-states-each-row.spec.ts`](../apps/cli/src/root/list/human-inventory-states-each-row.spec.ts)

##### Ordinary listings report local state without registry assessment

- Requirement: `cli/list/ordinary-inventory-is-local`
- Owner: `workspace-features`
- Statement: When an ordinary inventory is requested, AXM shall report the local inventory without consulting remote sources, verifying native currency, or inspecting Knowledge document contents, with explicit not-requested inspection and not-checked remote assessment; current presence and configured or observed agent associations shall remain visible. Unreadable presence shall remain unknown through inspection and shall not establish a missing installation or projection.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/list/command.test.ts`, `packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`
- Supersedes: `cli/list/ordinary-inventory-identifies-deprecation`
- Additional evidence: process via [`apps/cli-e2e/src/list-lifecycle.e2e.test.ts`](../apps/cli-e2e/src/list-lifecycle.e2e.test.ts) — The built CLI publishes and installs fixture packages in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.
- Additional evidence: process via [`apps/cli-e2e/src/local-inspection-without-registry.e2e.test.ts`](../apps/cli-e2e/src/local-inspection-without-registry.e2e.test.ts) — The compiled CLI inspects a real installed local Skill while its configured Registry returns 503 to every request. An independent HTTP journal stays empty for local inspection and observes an explicit remote-read control.
- Additional evidence: process via [`apps/cli-e2e/src/logical-agent-inventory.e2e.test.ts`](../apps/cli-e2e/src/logical-agent-inventory.e2e.test.ts) — A Skill installed from a controlled Registry is visible through overlapping native discovery routes. Root and typed list and show must agree on distinct agents even after the Registry is removed.
- Source: [`packages/core/workspace-features/src/inspection/extension-list/ordinary-inventory-is-local.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/ordinary-inventory-is-local.spec.ts)

##### List rejects incompatible remote filters

- Requirement: `cli/list/rejects-incompatible-filters`
- Owner: `cli`
- Statement: When the outdated filter is combined with deprecated or archived lifecycle filters, AXM shall reject the list invocation as a usage failure before querying Registry state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/list/command.test.ts`, `apps/cli/src/root/list/command.ts`
- Additional evidence: process via [`apps/cli-e2e/src/list-lifecycle.e2e.test.ts`](../apps/cli-e2e/src/list-lifecycle.e2e.test.ts) — The built CLI publishes and installs fixture packages in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.
- Source: [`apps/cli/src/root/list/rejects-incompatible-filters.spec.ts`](../apps/cli/src/root/list/rejects-incompatible-filters.spec.ts)

##### Deprecation listings report available replacement guidance

- Requirement: `cli/list/reports-deprecation-guidance`
- Owner: `workspace-features`
- Statement: When listing deprecated installations, AXM shall return the Registry’s deprecation reason, notes, and replacement availability for each matching installation.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/list/command.test.ts`, `packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`
- Source: [`packages/core/workspace-features/src/inspection/extension-list/reports-deprecation-guidance.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/reports-deprecation-guidance.spec.ts)

##### List reports incomplete Registry assessment

- Requirement: `cli/list/reports-incomplete-assessment`
- Owner: `workspace-features`
- Statement: When requested Registry assessment cannot obtain current metadata or requires archive contents to establish compatibility, AXM shall retain the affected installation with an unknown assessment and its reason, count it as unknown in coverage, and preserve independently assessed results without presenting unavailable evidence as current or active. Coverage shall partition applicable subjects into checked and unknown; inline configuration has no external release and is not applicable. Filter summaries shall count confirmed matches separately from unknown results.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/list/command.test.ts`, `packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`
- Supersedes: `cli/list/fails-when-registry-assessment-fails`
- Source: [`packages/core/workspace-features/src/inspection/extension-list/reports-incomplete-assessment.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/reports-incomplete-assessment.spec.ts)

##### List reports the current inventory across extension types

- Requirement: `cli/list/reports-the-cross-type-inventory`
- Owner: `workspace-features`
- Statement: When listing extensions, AXM shall report the current local inventory matching any requested agent filter across all extension types or the union of explicitly selected types without duplicates, including configured extensions that are disabled or missing. List items shall report management as direct for a direct declaration or pack for a member supplied only by packs, identify each distinct active pack that supplies the extension in either case, and count each item once under its management category. Pack items shall report the active member count across the full workspace independently of list filters, zero for dormant packs and null for unavailable membership.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example
- Derived from: `apps/cli/src/root/list/command.test.ts`, `packages/core/workspace-features/src/inspection/extension-list/list-extensions.ts`
- Source: [`packages/core/workspace-features/src/inspection/extension-list/reports-the-cross-type-inventory.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/reports-the-cross-type-inventory.spec.ts)

##### A lockfile row alone never makes an extension desired or retained

- Requirement: `cli/lock-state-never-creates-reachability`
- Owner: `workspace-features`
- Statement: An accepted-resolution row in the lockfile that no settings entry desires shall not cause the workspace to acquire, realize, or report that extension or pack as present: sync shall retire such a row, including one a workspace-authored declaration of the same name shadows, without touching the authored content and with no further change on a second sync, while a row an unresolved Pack could still route is never read as unreached and the unresolved Pack is reported rather than any clean result.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Reachability is decided where desired state is read: the settings entries and the accepted resolutions are both on disk, and the records built from them are what every command downstream consults.
- Methods: decision-table, contract
- Derived from: `packages/core/workspace-features/src/sync/lock-only-rows-are-never-acquired.test.ts`
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/lock-state-never-creates-reachability.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/lock-state-never-creates-reachability.spec.ts)

##### Adding an inline MCP connection records it as authored configuration and realizes it

- Requirement: `cli/mcps/add/records-and-realizes-inline-configuration`
- Owner: `workspace-features`
- Statement: When an inline MCP connection is added by command or url, AXM shall record it in axm.json as authored configuration, realize it in the native configuration of configured agents that can represent it, and report the applied change.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: decision-table
- Derived from: `cli/mcps/inline-lifecycle-is-idempotent`, `cli/mcps/projects-to-every-configured-agent`, `cli/mcps/inline-entries-are-authoritative-as-authored`, `packages/core/workspace-features/src/configuration/inline-mcp/add-inline-mcp-server.ts`, `apps/cli/help/topics/mcps.md`
- Additional evidence: process via [`apps/cli-e2e/src/command.e2e.test.ts`](../apps/cli-e2e/src/command.e2e.test.ts) — Runs the built CLI to observe inline MCP lifecycle argv, exit codes, JSON envelopes, connection counts in adoption previews, and native files, and invokes the built error runtime with a synthetic secret to establish redaction in human verbose and debug modes.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts) — Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
- Source: [`packages/core/workspace-features/src/configuration/inline-mcp/add-records-and-realizes-inline-configuration.spec.ts`](../packages/core/workspace-features/src/configuration/inline-mcp/add-records-and-realizes-inline-configuration.spec.ts)

##### An imported MCP connection is adopted once and reaches every configured agent

- Requirement: `cli/mcps/adopt/adoption-reaches-every-configured-agent`
- Owner: `workspace-features`
- Statement: When an MCP connection found in one agent's native configuration is explicitly adopted with mcps adopt, AXM shall record it once without an agent subset and shall report every native target it will write in preview and apply.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production configuration and reconciliation share a native temporary workspace; settings, lockfile and projection observations include physical files and links.
- Methods: example
- Derived from: `cli/mcps/inline-lifecycle-is-idempotent`, `cli/mcps/projects-to-every-configured-agent`, `cli/sync/realizes-desired-state`, `packages/core/workspace-features/src/configuration/mcp-adoption/adopt-mcp-servers.ts`
- Supersedes: `cli/mcps/import/adoption-reaches-every-configured-agent`
- Assumptions: Claude Code and Cursor keep distinct project-scope MCP configuration files, so a server present in one file and absent from the other observes adoption reaching a second agent.
- Source: [`packages/core/workspace-features/src/configuration/mcp-adoption/adoption-reaches-every-configured-agent.spec.ts`](../packages/core/workspace-features/src/configuration/mcp-adoption/adoption-reaches-every-configured-agent.spec.ts)

##### The explicitly selected MCP adoption batch commits atomically

- Requirement: `cli/mcps/adopt/selected-batch-is-atomic`
- Owner: `workspace-features`
- Statement: AXM shall treat all discovered unmanaged MCP candidates as one adoption batch unless names explicitly select a subset; any selected blocker or stale native source shall prevent the batch from changing desired state or native files, while a valid explicit subset may commit without altering excluded declarations.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Temporary workspace and native files observe the transaction and stale-source boundary.
- Methods: example
- Derived from: `cli/mutations-are-closure-atomic`
- Supersedes: `cli/mcps/import/selected-batch-is-atomic`
- Source: [`packages/core/workspace-features/src/configuration/mcp-adoption/selected-batch-is-atomic.spec.ts`](../packages/core/workspace-features/src/configuration/mcp-adoption/selected-batch-is-atomic.spec.ts)

##### Inline MCP header inputs split on their first equals sign

- Requirement: `cli/mcps/header-values-use-equals`
- Owner: `cli-e2e`
- Statement: The mcps add --header option shall accept NAME=VALUE, preserving equals signs and colons in VALUE. The --header-env option shall retain NAME=ENV_NAME symbolic references. Preview shall describe the same connection without writes. Missing equals separators and duplicate header names ignoring case shall fail as usage errors without changing the workspace.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `actionable-diagnostics`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI observes parsing of repeated public flag values, the persisted connection, and refusal without writes.
- Methods: example, decision-table
- Derived from: `cli/mcps/add/records-and-realizes-inline-configuration`
- Source: [`apps/cli-e2e/src/mcp-header-values-use-equals.spec.ts`](../apps/cli-e2e/src/mcp-header-values-use-equals.spec.ts)

##### Inline MCP entries stay authoritative exactly as authored

- Requirement: `cli/mcps/inline-entries-are-authoritative-as-authored`
- Owner: `workspace-kernel`
- Statement: An inline MCP entry authored in axm.json shall remain the authoritative configuration exactly as written when other entries are changed, shall be carried as inline authority in desired state, and shall never gain an accepted resolution.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `cli/mcps/inline-authority-is-operation-coherent`, `cli/mcps/projects-to-every-configured-agent`
- Supersedes: `cli/mcps/inline-authority-is-operation-coherent`
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/settings/inline-mcp-entries-are-authoritative-as-authored.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/settings/inline-mcp-entries-are-authoritative-as-authored.spec.ts)

##### The human MCP inventory shows local name and source as separate columns

- Requirement: `cli/mcps/list/human-inventory-separates-local-name-and-source`
- Owner: `cli`
- Statement: When listing MCP connections, AXM shall count each local name once and present local names, sources and available package versions as separate columns so connections sharing one source remain individually identifiable.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: example
- Derived from: `cli/mcps/list/local-name-source-and-resolution-are-distinct`
- Source: [`apps/cli/src/root/mcps/list/human-inventory-separates-local-name-and-source.spec.ts`](../apps/cli/src/root/mcps/list/human-inventory-separates-local-name-and-source.spec.ts)

##### MCP source distribution choice is explicit and stable

- Requirement: `cli/mcps/source-distribution-selection-is-stable`
- Owner: `workspace-kernel`
- Statement: AXM shall select one distribution per local MCP connection independently of agent order, persist a selector based on stable distribution properties, and refuse unresolved, disappearing or ambiguous selections before projection.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/source-distribution-selection-is-stable.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/source-distribution-selection-is-stable.spec.ts)

##### Uninstall removes one local MCP connection and retains shared source state

- Requirement: `cli/mcps/uninstall/removes-one-local-connection-at-a-time`
- Owner: `workspace-features`
- Statement: When a locally named MCP connection is uninstalled, AXM shall remove only that connection from axm.json and agent configuration, and shall retain the shared source's package content and accepted resolution until no connection to that source remains.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/mcp-connections/removes-one-local-connection-at-a-time.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/mcp-connections/removes-one-local-connection-at-a-time.spec.ts)

##### Updating one locally named connection advances every connection sharing its source

- Requirement: `cli/mcps/update/shared-source-update-is-closure-wide`
- Owner: `workspace-features`
- Statement: When an update targets one locally named package-backed MCP connection, AXM shall advance the single accepted resolution of its shared source and refresh the agent configuration of every connection to that source, rather than advancing the named connection alone.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/update/mcp-connections/shared-source-update-is-closure-wide.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/mcp-connections/shared-source-update-is-closure-wide.spec.ts)

##### Migrate replaces or removes a deprecated installed extension

- Requirement: `cli/migrate/acts-on-deprecation`
- Owner: `workspace-features`
- Statement: Migration shall plan selected Registry replacements and removals together, automatically replace only enabled superseded sources with available same-type or cross-type successors and remove obsolete sources, leave manual choices and Pack-owned members unchanged in automatic batches, and refuse those targets individually.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/migrate-deprecated.spec.ts`](../packages/core/workspace-features/src/lifecycle/migrate-deprecated.spec.ts)

##### Migration preview preserves the workspace

- Requirement: `cli/migrate/preview-is-pure`
- Owner: `workspace-features`
- Statement: Previewing an obsolete or superseded installed extension shall report the migration plan without changing desired settings, accepted resolution, retained packages, or agent projections.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/migrate/preview-is-pure.spec.ts`](../packages/core/workspace-features/src/lifecycle/migrate/preview-is-pure.spec.ts)

##### Review deprecated extensions together during update or migration

- Requirement: `cli/migrate/review-deprecated-extensions`
- Owner: `cli-e2e`
- Statement: Interactive migration shall offer one editable review of replacements, removals and retained installations with visible review and cancellation keys on narrow terminals followed by confirmation, also offered after a successful interactive extension update with deprecation warnings, while unattended updates keep deprecated installations and workspace migration requires explicit --all to apply the recommendations or --preview to inspect them.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI reads a local Registry and writes a real workspace. Interactive examples exercise terminal input on macOS and Linux.
- Methods: example
- Source: [`apps/cli-e2e/src/migration-review.spec.ts`](../apps/cli-e2e/src/migration-review.spec.ts)

##### Preview and approval report the proposed changes and their limits

- Requirement: `cli/operation-review-reports-proposals`
- Owner: `cli`
- Statement: Human review before approval and in preview shall count only proposed material changes to eligible units, identify unknown, skipped, inapplicable and blocked work distinctly, and limit claims about unchanged resolutions to the evidence available. Preview and successful application shall identify each changed extension in the same order with its action, known version transition and applicable destination.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Review and completion render the operation units directly. The resulting text exposes the counts, labels and reasons a person sees.
- Methods: example, decision-table
- Source: [`apps/cli/src/operation-review-reports-proposals.spec.ts`](../apps/cli/src/operation-review-reports-proposals.spec.ts)

##### Configuring a Pack-supplied member declares no acquisition

- Requirement: `cli/pack-member-configuration-does-not-create-acquisition-intent`
- Owner: `workspace-features`
- Statement: A settings entry that declares no source shall configure the member an installed Pack supplies under that local name: it shall record only the preferences it states, contribute no dependency root, version constraint, source resolution, or retention claim, and leave the Pack free to advance that member's version; changing activation for a member no direct entry declares shall write such an entry rather than copy the member's source or range, while an entry that does declare a source shall keep its constraint and the refusal that constraint earns.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `extension-adoption`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Derived from: `cli/activation-follows-desired-state`
- Open questions: Whether a Pack transition that replaces a member identity under the same local name should refuse to carry the preference across, or move it; the current implementation keeps the preference bound to the local name.
- Source: [`packages/core/workspace-features/src/lifecycle/activation/pack-member-configuration-does-not-create-acquisition-intent.spec.ts`](../packages/core/workspace-features/src/lifecycle/activation/pack-member-configuration-does-not-create-acquisition-intent.spec.ts)

##### Pack inspection refuses identity mismatches and preserves incomplete local facts

- Requirement: `cli/packs/show/rejects-mismatched-and-unavailable-packs`
- Owner: `workspace-features`
- Statement: Local Pack inspection shall refuse unmatched or conflicting identities without describing a different Pack, while retaining justified local facts with incomplete coverage when the matching Pack manifest is unavailable or malformed.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `packages/core/workspace-features/src/inspection/packs/pack-members.ts`
- Source: [`packages/core/workspace-features/src/inspection/packs/show-rejects-mismatched-and-unavailable-packs.spec.ts`](../packages/core/workspace-features/src/inspection/packs/show-rejects-mismatched-and-unavailable-packs.spec.ts)

##### Pack inspection reports declared members and observed state

- Requirement: `cli/packs/show/reports-authored-membership-and-observed-state`
- Owner: `workspace-features`
- Statement: When inspecting a configured pack, AXM shall report the pack’s source authority, canonical manifest, and, for each declared member, its authored declaration (constraint and explicit Registry endpoint or inherited source), the local names it is held under, the source identity it is bound to, its resolution status (accepted, authored, or unresolved with a reason), and its desired reachability judged from the canonical observation of the member: satisfying when the member is desired and its accepted or authored version is inside this pack’s range, excluded when that version is outside it, and missing when no desired route reaches it; inspection shall never invent an accepted resolution or expose a resolution key.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `packages/core/workspace-features/src/inspection/packs/pack-members.ts`, `apps/cli-e2e/src/scope-consistency.e2e.test.ts`
- Source: [`packages/core/workspace-features/src/inspection/packs/show-reports-authored-membership-and-observed-state.spec.ts`](../packages/core/workspace-features/src/inspection/packs/show-reports-authored-membership-and-observed-state.spec.ts)

##### The one-shot release-age override reaches every command the gate can block

- Requirement: `cli/policy-overrides-reach-every-blocked-command`
- Owner: `cli`
- Statement: Every command whose outcome the minimum release age can change shall accept --ignore-release-age; that flag shall carry the same one-shot meaning on every command that accepts it and a newly accepted release shall identify the one-shot exception in the operation result; and no other flag shall grant that bypass.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: contract, decision-table, static
- Derived from: `cli/force-bypasses-only-named-policies`
- Open questions: Whether enabling an already-installed extension should resolve from source at all, or should read only the accepted resolution and never reach the gate. Activation accepts the override today because the gate can block it today; deciding that question may remove activation from the gated inventory instead.
- Limitation: The decision table exercises root and typed install and update, sync and agent addition. Commands routing into the same handler share its behavior by construction, and the registration and parser checks below do cover every path. Retires when: The specification harness exports a driver for every gate-blockable command path, letting the decision table run per path.
- Source: [`apps/cli/src/cli-flags/policy-overrides-reach-every-blocked-command.spec.ts`](../apps/cli/src/cli-flags/policy-overrides-reach-every-blocked-command.spec.ts)

##### Whole-file projection overrides reach every command that writes or deletes projections

- Requirement: `cli/projection-overrides-reach-every-projecting-command`
- Owner: `cli`
- Statement: Every command that can write a whole-file projection shall accept --replace-unrecorded and every command that can delete one shall accept --discard-modified; each flag shall carry one definition and reach the projection writers only from the command's own parsed value; a refusal of an unrecorded file shall name the same invocation with --replace-unrecorded; and without --discard-modified a recorded file modified since AXM last wrote it shall be retained and reported, while with it the file shall be deleted.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: contract, decision-table, static, example
- Derived from: `cli/force-bypasses-only-named-policies`, `workspace/subagents/native-locations-respect-shape-and-proof`
- Assumptions: Commands that reach projection writers only through a confirmation they do not own (authoring, forking, demotion, pack membership edits, migration) keep both policies and offer neither flag; their refusals name no flag.
- Limitation: The overrides are exercised through `axm sync`; the other registered routes reach the same posture through `withManagedOutputOverrides`, which the static checks below cover for every call site. Retires when: The specification harness exports a driver for every projecting command path, letting the decision table run per path.
- Source: [`apps/cli/src/cli-flags/projection-overrides-reach-every-projecting-command.spec.ts`](../apps/cli/src/cli-flags/projection-overrides-reach-every-projecting-command.spec.ts)

##### Publication selectors and filters narrow the workspace-authored set

- Requirement: `cli/publication-selects-matching-authored-extensions`
- Owner: `workspace-features`
- Statement: Root publish shall select matching workspace-authored extensions using fully qualified or type-qualified selectors and globs or argument-free owner, type and exclusion filters, while type-specific publication shall interpret its names, globs, fully qualified selectors and filters only within that type, each defaulting to all authored candidates in its scope.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Selection is decided by the publish use case over the workspace's authored records; running it against a real file Registry shows exactly which archives the selection distributed.
- Methods: decision-table, example
- Derived from: `cli/publish/selectors-and-filters-narrow-authored-candidates`, `apps/cli/help/topics/publish.md`, `apps/cli/src/root/publish/command.ts`, `apps/cli/src/root/publish/per-type-command.ts`
- Supersedes: `cli/publish/selectors-and-filters-narrow-authored-candidates`
- Open questions: For an explicit selector with no match, including a fully qualified name of another type at a type-specific command, which diagnostic and result status are required? The selection must not broaden, but this owner does not fix the no-match reporting policy.
- Limitation: The examples use file Registry destinations and a bounded selector/filter decision table. They do not establish every glob shape, repeated-filter combination, or remote Registry interaction. Retires when: Retain the type-bound selection evidence while adding any newly accepted selector grammar and interaction cases under their exact applicability.
- Source: [`packages/core/workspace-features/src/publishing/selection/publication-selects-matching-authored-extensions.spec.ts`](../packages/core/workspace-features/src/publishing/selection/publication-selects-matching-authored-extensions.spec.ts)

##### Pack dependency inclusion adds only workspace-authored members

- Requirement: `cli/publish/dependency-inclusion-adds-only-authored-pack-members`
- Owner: `workspace-features`
- Statement: For a selected pack, publish shall add its workspace-authored dependencies only when dependency inclusion is explicitly requested, retain external dependencies as Registry references, and leave unrelated authored extensions outside the selection.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/publish.md`, `apps/cli/src/root/publish/command.ts`
- Source: [`packages/core/workspace-features/src/publishing/selection/dependency-inclusion-adds-only-authored-pack-members.spec.ts`](../packages/core/workspace-features/src/publishing/selection/dependency-inclusion-adds-only-authored-pack-members.spec.ts)

##### Relative paths start in the selected directory

- Requirement: `cli/relative-paths-start-in-selected-directory`
- Owner: `cli-e2e`
- Statement: AXM shall resolve relative command paths and configured local sources from the selected workspace directory.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI parses global arguments and selects its execution directory before composing workspace services; a real process establishes the selected filesystem boundary.
- Methods: example, decision-table
- Derived from: `apps/cli-e2e/src/directory.e2e.test.ts`, `apps/cli/help/topics/basic-usage.md`, `apps/cli/help/topics/environment.md`
- Source: [`apps/cli-e2e/src/relative-paths-start-in-selected-directory.spec.ts`](../apps/cli-e2e/src/relative-paths-start-in-selected-directory.spec.ts)

##### Root activation names an unversioned extension identity

- Requirement: `cli/root-activation-accepts-unversioned-fqns`
- Owner: `workspace-features`
- Statement: Root enable and disable shall accept an unversioned FQN for every installable extension type, route it through the same activation use case as the typed form, and reject other target grammar as usage before workspace work. A fully qualified target shall never change an extension with a different owner. Preview shall leave durable state unchanged.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: decision-table, example
- Derived from: `cli/activation-follows-desired-state`
- Additional evidence: process via [`apps/cli-e2e/src/root-activation.e2e.test.ts`](../apps/cli-e2e/src/root-activation.e2e.test.ts) — Runs the built CLI to exercise root FQN disable and enable of an authored skill, inspect settings after apply, and prove preview writes nothing.
- Source: [`packages/core/workspace-features/src/lifecycle/activation/root-activation-accepts-unversioned-fqns.spec.ts`](../packages/core/workspace-features/src/lifecycle/activation/root-activation-accepts-unversioned-fqns.spec.ts)

##### Initialization treats coding-agent membership as a set

- Requirement: `cli/setup/agent-membership-is-a-set`
- Owner: `workspace-features`
- Statement: When axm init resolves coding-agent membership, it shall offer each configurable agent exactly once however many configuration, detection, or suggestion sources name that agent, and shall record the resolved membership as a set, so overlapping evidence or a repeated request never yields a duplicated agent or an unwritable workspace.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
- Methods: example
- Derived from: `packages/core/workspace-features/src/configuration/setup/agent-selection.ts`
- Source: [`packages/core/workspace-features/src/configuration/setup/agent-membership-is-a-set.spec.ts`](../packages/core/workspace-features/src/configuration/setup/agent-membership-is-a-set.spec.ts)

##### Initialization discloses effective telemetry before changes

- Requirement: `cli/setup/discloses-effective-telemetry`
- Owner: `cli`
- Statement: Human initialization previews and final interactive confirmation shall disclose effective all, errors-only, or off telemetry before applying workspace changes, following existing environment precedence without persisting a separate consent setting.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The application preview runs against a real temporary workspace and the production confirmation adapter exposes its disclosure through the screen question seam.
- Methods: example
- Derived from: `system/security/telemetry-consent-and-precedence`
- Source: [`apps/cli/src/root/init/discloses-effective-telemetry.spec.ts`](../apps/cli/src/root/init/discloses-effective-telemetry.spec.ts)

##### First initialization describes its writes and preserves instruction content

- Requirement: `cli/setup/first-use-plan-and-migration`
- Owner: `cli-e2e`
- Statement: First initialization shall describe the same configuration, bundled skill, native targets, instruction choice, migration, retained files, warnings and blockers in human and machine previews before approval, with a blocked preview remaining a successful read-only assessment and offering no apply command, report observed changes after apply, and replace only the regular instruction file used to seed its missing canonical source after verifying identical content, while preserving other instruction files and the Git index; a differing instruction file AXM has no record of writing stops initialization before any write unless replacement is explicit.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: process; selection: per-change
- Boundary rationale: The shipped CLI owns the confirmation display, bundled installation, filesystem migration, and resulting report.
- Methods: example
- Source: [`apps/cli-e2e/src/init-first-use.spec.ts`](../apps/cli-e2e/src/init-first-use.spec.ts)

##### axm init initializes the selected workspace

- Requirement: `cli/setup/initializes-selected-workspace`
- Owner: `cli`
- Statement: When axm init is approved for an uninitialized directory, AXM shall create the selected workspace settings, lockfile, and bundled AXM skill for the chosen agents while preserving other scopes and requiring an explicit affirmative answer to proceed interactively without agents.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Creating the settings document and lockfile belongs to the configuration feature while the bundled official skill travels with the executable, so the application layer that composes both is the lowest layer at which one initialization produces all three; the artifacts it writes are files in a real directory.
- Methods: example
- Derived from: `cli/setup/unattended-apply-requires-explicit-intent`
- Additional evidence: process via [`apps/cli-e2e/src/init.e2e.test.ts`](../apps/cli-e2e/src/init.e2e.test.ts) — This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.
- Source: [`apps/cli/src/root/init/initializes-selected-workspace.spec.ts`](../apps/cli/src/root/init/initializes-selected-workspace.spec.ts)

##### An initialization preview resolves every input it would otherwise ask about, and says how

- Requirement: `cli/setup/preview-resolves-inputs-without-prompts`
- Owner: `workspace-features`
- Statement: When axm init runs in preview mode, it shall resolve evidence-backed inputs and disclose when an agent choice is still required among the inputs an interactive run would ask about — the coding agents to configure and the instruction source to use — without raising a prompt, shall present the same candidate whether or not the request preapproved it, and shall name how each default was chosen. Project membership shall default only from project evidence; workstation evidence shall remain unselected suggestions, while user scope may select workstation evidence. The candidate report shall exclude undetected, unselected catalog entries. An explicit instruction source or off choice shall bypass its questions and agree between preview and apply.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
- Methods: example
- Derived from: `cli/setup/preview-is-pure`
- Source: [`packages/core/workspace-features/src/configuration/setup/preview-resolves-inputs-without-prompts.spec.ts`](../packages/core/workspace-features/src/configuration/setup/preview-resolves-inputs-without-prompts.spec.ts)

##### Repeated initialization preserves the existing workspace

- Requirement: `cli/setup/rerun-preserves-existing-configuration`
- Owner: `workspace-features`
- Statement: When axm init runs against an initialized workspace, AXM shall preserve its settings, lockfile, authored content, and agent outputs even if different agents are supplied, directing membership changes to the agent commands, except that it shall settle an instruction-management choice the project workspace has never recorded: asking where a prompt can open, applying an explicit instruction choice or the documented default under preapproval, and otherwise leaving the choice open. Settling that choice shall block, with a recovery, on a differing alias AXM has no record of writing rather than silently preserving it, and shall refuse a lockfile version this CLI does not read before writing anything.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
- Methods: example
- Derived from: `cli/setup/initializes-selected-workspace`
- Additional evidence: process via [`apps/cli-e2e/src/init.e2e.test.ts`](../apps/cli-e2e/src/init.e2e.test.ts) — This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.
- Source: [`packages/core/workspace-features/src/configuration/setup/rerun-preserves-existing-configuration.spec.ts`](../packages/core/workspace-features/src/configuration/setup/rerun-preserves-existing-configuration.spec.ts)

##### Unattended initialization applies only what the request said explicitly

- Requirement: `cli/setup/unattended-apply-requires-explicit-intent`
- Owner: `workspace-features`
- Statement: When axm init would apply unattended to a workspace that has no settings, AXM shall apply only when preapproval, an explicit scope, and at least one explicit agent are all present, and shall otherwise report that approval is required without writing anything. Preapproval never implies replacing a differing instruction alias AXM has no record of writing.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production setup runs against native temporary project and user directories; persisted state and untouched scope are observed on disk.
- Methods: decision-table
- Derived from: `cli/machine-mode-never-prompts`
- Additional evidence: process via [`apps/cli-e2e/src/init.e2e.test.ts`](../apps/cli-e2e/src/init.e2e.test.ts) — This Vitest entrypoint executes the imported cli-commands/init/command.e2e.ts scenarios through real CLI processes. They observe bundled files, unattended initialization prerequisites, and repeated initialization preserving declared configuration. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.
- Source: [`packages/core/workspace-features/src/configuration/setup/unattended-apply-requires-explicit-intent.spec.ts`](../packages/core/workspace-features/src/configuration/setup/unattended-apply-requires-explicit-intent.spec.ts)

##### Bundled official-skill recovery rewrites the settings entry to bundled ownership and retires the Registry resolution

- Requirement: `cli/skills/install/bundled-recovery-rewrites-entry-and-retires-resolution`
- Owner: `workspace-features`
- Statement: When the workspace desires the official AXM skill from the Registry, installing the bundled official AXM skill shall rewrite that skill's axm.json entry to bundled workspace-owned content, retire its accepted Registry resolution, materialize the canonical content and the agent projection, leave every other accepted resolution and every other copy of the skill intact, and change nothing when repeated. The installation shall succeed only when the package the rewritten state selects is the bundled release, read back from its installed manifest and entry document, and compatible with the running AXM CLI; otherwise it shall fail and restore the configuration, lock state, and canonical content it found. An unowned native artifact shall be preserved even with --replace-unrecorded; refusal shall name the entry and resolved target, explain missing ownership proof, and direct the owner to preserve content and retire conflicting entries before previewing bundled installation. Owner cleanup shall permit supported recovery without deleting the former target.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Derived from: `cli/skills/install/bundled-recovery-converges`, `cli/lint/declared-official-skill-must-be-compatible`, `cli/lint/compatibility-result-names-reason-and-recovery`, `apps/cli-e2e/src/cli-commands/skills/install/command.e2e.ts`
- Supersedes: `cli/skills/install/bundled-recovery-converges`
- Source: [`packages/core/workspace-features/src/lifecycle/install/skills/bundled-recovery-rewrites-entry-and-retires-resolution.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/skills/bundled-recovery-rewrites-entry-and-retires-resolution.spec.ts)

##### Bundled official-skill recovery never overwrites a workspace-authored official skill

- Requirement: `cli/skills/install/preserves-authored-official-skill`
- Owner: `workspace-features`
- Statement: When the workspace authors a skill named axm, installing the bundled official AXM skill shall be blocked before any change in preview and in a forced apply, even beside another copy of the official skill, shall name the authored skill as the cause, and shall leave configuration, lock state, the authored source, and every other copy byte-for-byte intact.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `cli/skills/install/bundled-recovery-converges`
- Supersedes: `cli/skills/install/bundled-recovery-converges`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-authoring-observations.e2e.test.ts) — The public grammar creates packages on disk, selects exact candidates in two-package directories, and preserves authored bytes when imported, forked, or refused.
- Source: [`packages/core/workspace-features/src/lifecycle/install/skills/preserves-authored-official-skill.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/skills/preserves-authored-official-skill.spec.ts)

##### Sync never changes configuration and never advances a satisfying resolution

- Requirement: `cli/sync/preserves-configuration-and-resolutions`
- Owner: `workspace-features`
- Statement: Sync shall preserve axm.json and authored manifests byte for byte, preserve satisfying accepted resolutions of still-desired extensions, restore missing acquired content only from the accepted identity even when newer content exists, and select every member of a configured Pack it recovers within that member's effective desired constraint so that a direct pin on a shared member holds; an incompatible accepted identity shall block until an explicit resolution transition is authorized, retiring an unreachable accepted record shall not count as advancing a resolution, and selected materializations shall report structured previous and proposed source/version, observed reason, and downgrade facts with unavailable versions and incomparable downgrades explicit rather than inferred from display labels.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `workspace/desired-state/effective-constraint-has-one-owner`
- Source: [`packages/core/workspace-features/src/sync/preserves-configuration-and-resolutions.spec.ts`](../packages/core/workspace-features/src/sync/preserves-configuration-and-resolutions.spec.ts)

##### Sync leaves undeclared authored extensions alone

- Requirement: `cli/sync/preserves-undeclared-authored-extensions`
- Owner: `workspace-features`
- Statement: When an authoring root holds an authored extension or authored lookalike that no workspace declaration names, sync shall not project, remove, or rewrite it and shall not count it as unconverged.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/sync/realizes-desired-state`
- Supersedes: `cli/sync/preserves-undeclared-authored-packages`
- Additional evidence: process via [`apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts`](../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts) — Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.
- Source: [`packages/core/workspace-features/src/sync/preserves-undeclared-authored-extensions.spec.ts`](../packages/core/workspace-features/src/sync/preserves-undeclared-authored-extensions.spec.ts)

##### Sync preserves content outside declaration or ownership authority

- Requirement: `cli/sync/preserves-unowned-agent-content`
- Owner: `workspace-features`
- Statement: For file artifacts outside native MCP and Hook declaration authority, sync shall retire or overwrite only content with AXM ownership proof and preserve hand-authored neighbors. For native MCP entries and Hook registrations, validated effective declarations shall authorize their exact units without a marker or adoption gate; sync shall preserve unselected native units and shall not prune registrations solely because their declarations disappear.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Source: [`packages/core/workspace-features/src/sync/preserves-unowned-agent-content.spec.ts`](../packages/core/workspace-features/src/sync/preserves-unowned-agent-content.spec.ts)

##### Sync removes installed extensions that desired state no longer includes

- Requirement: `cli/sync/removes-leftover-installed-extensions`
- Owner: `workspace-features`
- Statement: When an extension proven by accepted metadata in the install root is reached by no desired route, sync shall preview its canonical path for removal as unreachable acquired content, and shall remove that extension's package directory, any accepted record for it, and the agent projections AXM owns for it without following symbolic links out of the install root, leaving desired extensions and unproven install-root content untouched even after total accepted metadata loss, and shall report convergence only when no such extension remains.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/sync/realizes-desired-state`, `cli/sync/preserves-unowned-agent-content`
- Supersedes: `cli/sync/removes-leftover-installed-packages`
- Additional evidence: process via [`apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts`](../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts) — Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.
- Source: [`packages/core/workspace-features/src/sync/removes-leftover-installed-extensions.spec.ts`](../packages/core/workspace-features/src/sync/removes-leftover-installed-extensions.spec.ts)

##### Sync removes obsolete skill links only with exact accepted source proof

- Requirement: `cli/sync/removes-obsolete-storage-root-links`
- Owner: `workspace-features`
- Statement: When an agent skill-folder symbolic link points directly to the exact canonical source identified by its accepted resolution and no desired route expects it, including when its target is missing, sync shall remove the link, and sync shall preserve symbolic links without that proof even when they point inside a current AXM storage root.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Derived from: `cli/sync/preserves-unowned-agent-content`
- Additional evidence: process via [`apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts`](../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts) — Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.
- Source: [`packages/core/workspace-features/src/sync/removes-obsolete-storage-root-links.spec.ts`](../packages/core/workspace-features/src/sync/removes-obsolete-storage-root-links.spec.ts)

##### Unreadable agent configuration prevents reconciliation

- Requirement: `cli/sync/unreadable-agent-configuration-prevents-reconciliation`
- Owner: `workspace-features`
- Statement: When an agent skill-directory configuration source cannot be read, or an agent's native MCP configuration file cannot be decoded as the configuration its format requires, AXM shall report the configuration failure before changing workspace or agent files, without treating the agent's outputs as absent or already reconciled.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: decision-table, example
- Assumptions: A JSON MCP configuration whose root is an array is the smallest file that parses but is not the map the format requires, so it stands for every undecodable native MCP configuration.
- Source: [`packages/core/workspace-features/src/sync/unreadable-agent-configuration-prevents-reconciliation.spec.ts`](../packages/core/workspace-features/src/sync/unreadable-agent-configuration-prevents-reconciliation.spec.ts)

##### Agent filters match any selected agent

- Requirement: `cli/type-list-agent-filters-match-any-selected-agent`
- Owner: `workspace-features`
- Statement: When filtering a root or typed inventory by agents, AXM shall retain only entries of the selected types observed by or configured for any selected agent, applying that selection before source assessment and coverage counts.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/skills/list.test.ts`, `apps/cli/src/root/subagents/list/handler.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/list-lifecycle.e2e.test.ts`](../apps/cli-e2e/src/list-lifecycle.e2e.test.ts) — The built CLI publishes and installs fixture packages in a file Registry, then observes combined lifecycle and agent filters, separate JSON metadata, an invalid combination, workspace purity, and ordinary listing after the Registry is removed.
- Source: [`packages/core/workspace-features/src/inspection/type-list-agent-filters-match-any-selected-agent.spec.ts`](../packages/core/workspace-features/src/inspection/type-list-agent-filters-match-any-selected-agent.spec.ts)

##### Typed inspection filters outcomes and identifies unconfigured agents

- Requirement: `cli/type-shows-filter-agent-outcomes`
- Owner: `workspace-features`
- Statement: Every typed show route shall filter agent output statuses to the selected agents and report each requested unconfigured agent as not configured, without changing workspace membership or durable state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: decision-table, example
- Derived from: `cli/agent-selection-is-membership-or-filter`
- Source: [`packages/core/workspace-features/src/inspection/type-shows-filter-agent-outcomes.spec.ts`](../packages/core/workspace-features/src/inspection/type-shows-filter-agent-outcomes.spec.ts)

##### Type inspection identifies missing entries

- Requirement: `cli/type-shows-report-missing-entries`
- Owner: `cli`
- Statement: When a skills show, mcps show, subagents show, rules show, hooks show, or knowledge show target has no configured, installed, or detected local entry, AXM shall emit an inspection result retaining the selected request as not-found, exit with code 3, and provide a read-only command for inspecting the available entries.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/shared/extension-show.test.ts`, `apps/cli/src/root/shared/extension-show.ts`
- Source: [`apps/cli/src/root/shared/type-shows-report-missing-entries.spec.ts`](../apps/cli/src/root/shared/type-shows-report-missing-entries.spec.ts)

##### Uninstall refuses an installed extension the workspace does not configure

- Requirement: `cli/uninstall/refuses-undesired-target`
- Owner: `workspace-features`
- Statement: A root or typed uninstall shall preserve qualified identity through selection and shall never uninstall a different owner’s extension by local name. When a root or type uninstall names an identity that no desired route reaches while it is installed in the install root, it shall refuse as an unmet precondition before any change and tell the user that axm sync reconciles installed extensions that are not configured; and every uninstall preview and result shall list as removed only paths that exist and are removed, and as updated only files whose content changes.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: decision-table
- Derived from: `cli/uninstall/is-idempotent`, `cli/uninstall/reports-removed-and-retained-state`
- Additional evidence: process via [`apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts`](../apps/cli-e2e/src/leftover-installed-extensions.e2e.test.ts) — Runs the built CLI against a persisted workspace holding leftover installed extensions, an undeclared authored extension, an unrecognized install-root entry, and obsolete skill links, proving lint facts, the sync convergence exit status, uninstall refusal, and the files a real sync removes and keeps.
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/refuses-undesired-target.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/refuses-undesired-target.spec.ts)

##### Uninstall reports exact removed and retained state

- Requirement: `cli/uninstall/reports-removed-and-retained-state`
- Owner: `workspace-features`
- Statement: Uninstall preview and application of the same candidate shall identify the actual settings, accepted-resolution and owned projection units changed, acquired content removed, and authored or still-required content retained, with explicit retention reasons; absent and unverified content shall be distinguished from retained content, and shared native files shall not be reported as deleted when only their selected entry or owned region changes. Native withdrawal is bounded to configured agents in the selected scope; registrations for departing agents and registrations losing their last Pack route remain and are reported as retained without claiming execution stopped. Canonical deletion shall refuse retained native references to package code until the operator explicitly withdraws those registrations.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/reports-removed-and-retained-state.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/reports-removed-and-retained-state.spec.ts)

##### Uninstall retires a desired pack whose package cannot be read

- Requirement: `cli/uninstall/retires-a-desired-pack-whose-package-is-unreadable`
- Owner: `workspace-features`
- Statement: When uninstall targets a desired pack whose package manifest is missing or cannot be decoded, and every other desired pack is intact, AXM shall remove the pack's configuration and accepted resolution, shall delete no content it could not verify, shall report the removal as registration-only naming the unreadable manifest, and shall reach the same decision in preview and apply; accepted external Pack declarations shall continue to establish shared and direct member retention even when acquired manifests are unreadable, while an unresolved authored Pack graph shall remain blocked and shall change nothing.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/root-uninstall.e2e.test.ts`](../apps/cli-e2e/src/root-uninstall.e2e.test.ts) — Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/retires-a-desired-pack-whose-package-is-unreadable.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/retires-a-desired-pack-whose-package-is-unreadable.spec.ts)

##### A Knowledge bundle AXM cannot read is left out of the instructions file and reported

- Requirement: `cli/unreadable-knowledge-is-left-out-and-reported`
- Owner: `workspace-features`
- Statement: When an otherwise authorized operation projects instructions and a desired Knowledge bundle's package cannot be read or differs from its accepted resolution, AXM shall exclude that bundle, report the omission with its reason and remedy on commands that write or inspect the file, and preserve independent operations. Sync and activation that encounter present acquired-content drift shall instead refuse the unsafe closure, preserve its existing files, and report the explicit restoration route.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The omission is decided while the instructions file is projected and is reported on the unit that projected it; running a real removal over a real workspace shows both the file that was written and the report that accompanied it.
- Methods: example
- Derived from: `packages/core/extension-kinds/src/knowledge/manager.ts`, `packages/core/workspace-kernel/src/projection/planning.ts`, `packages/core/workspace-features/src/sync/knowledge-exclusions-are-reported.test.ts`, `packages/core/workspace-features/src/linting/catalog/workspace/conformance/workspace-state/test-helpers.ts`
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/knowledge/unreadable-knowledge-is-left-out-and-reported.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/knowledge/unreadable-knowledge-is-left-out-and-reported.spec.ts)

##### Unusable directories fail before the command runs

- Requirement: `cli/unusable-directories-fail-before-command`
- Owner: `cli-e2e`
- Statement: When a selected directory is missing, is a file, or cannot be traversed, AXM shall report a usage failure before executing the command or changing workspace state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI parses global arguments and selects its execution directory before composing workspace services; a real process establishes the selected filesystem boundary.
- Methods: example, decision-table
- Derived from: `apps/cli-e2e/src/directory.e2e.test.ts`, `apps/cli/help/topics/basic-usage.md`
- Source: [`apps/cli-e2e/src/unusable-directories-fail-before-command.spec.ts`](../apps/cli-e2e/src/unusable-directories-fail-before-command.spec.ts)

##### Targeted update routes bundled source to its converging recovery

- Requirement: `cli/update/bundled-source-routes-to-recovery`
- Owner: `workspace-features`
- Statement: When a targeted update names an extension whose source is bundled with the AXM executable, the update shall be blocked in preview and apply as a policy exclusion naming the bundled source, without contacting any Registry or changing workspace state, and the blocked outcome shall carry the bundled source as the fact a recovery route is offered for.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `cli/update/machine-result-names-bundled-source-blocker`, `apps/cli/src/root/update/blocker-suggestions.test.ts`
- Supersedes: `cli/update/machine-result-names-bundled-source-blocker`
- Source: [`packages/core/workspace-features/src/lifecycle/update/bundled-source-routes-to-recovery.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/bundled-source-routes-to-recovery.spec.ts)

##### Inline MCP connections stay outside package updates

- Requirement: `cli/update/inline-mcp-selection`
- Owner: `cli`
- Statement: Update and reinstall, in preview and apply, shall exclude inline MCP connections from package units, counts and progress, explain how to edit and sync connections explicitly named without a source filter in both human and machine results, and succeed without changes when only inline connections are selected.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The root and typed handlers run over temporary native workspaces with captured human reports, JSON documents and progress streams.
- Methods: decision-table, example
- Derived from: `cli/update/selects-configured-sources`, `cli/mcps/inline-entries-are-authoritative-as-authored`
- Source: [`apps/cli/src/root/update/inline-mcp-selection.spec.ts`](../apps/cli/src/root/update/inline-mcp-selection.spec.ts)

##### Verbose updates can suggest a scoped preview of a modern skill index

- Requirement: `cli/update/legacy-index-preview-is-conditional`
- Owner: `cli`
- Statement: Only after update successfully checks a directly installed, unaliased skill at an unambiguous public legacy index shall verbose human output show the file count and suggest a conditional skills install preview of that entry at the same origin's standard modern index, preserving the workspace scope, explicit directory, ordinary update action and machine output without probing or selecting the alternative.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The real install and update handlers and human and machine renderers operate in isolated native workspaces over an observed HTTP transport.
- Methods: decision-table, example
- Derived from: `cli/install/source-switches-are-previewed-and-atomic`
- Source: [`apps/cli/src/root/update/legacy-index-preview-is-conditional.spec.ts`](../apps/cli/src/root/update/legacy-index-preview-is-conditional.spec.ts)

##### A workspace update settles related Pack changes together and names what a refusal prevented

- Requirement: `cli/update/plans-coherent-groups-and-explains-blockers`
- Owner: `workspace-features`
- Statement: A workspace update shall plan selected Packs that share a member as one group against the same proposed graph, refuse a group whose constraints cannot be satisfied — a direct declaration of a shared member contributing its range like any Pack — before it writes anything, and report every selected Pack and directly declared member that refusal prevented together with every constraint that decided it, while a group that shares no member with a refused one remains free to settle and stays committed. Candidate validation or member-selection failures shall refuse their connected group without aborting unrelated work; aggregate projections shall retain the accepted content of refused groups.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example
- Derived from: `cli/update/advances-resolution-within-intent`, `cli/mutations-are-closure-atomic`, `workspace/desired-state/effective-constraint-has-one-owner`
- Open questions: Whether a blocked group should also report the newest Pack version it could have selected, which cli/update/explains-excluded-newer-versions owns separately.
- Source: [`packages/core/workspace-features/src/lifecycle/update/plans-coherent-groups-and-explains-blockers.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/plans-coherent-groups-and-explains-blockers.spec.ts)

##### Update is blocked for an extension the workspace does not desire

- Requirement: `cli/update/refuses-undesired-extensions`
- Owner: `workspace-features`
- Statement: When an update names an extension the workspace does not desire, the update shall be blocked as an unmet precondition before any change and shall leave configuration, lock state, and acquired content untouched.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production lifecycle and settlement services read and mutate a native temporary workspace; persisted desired state, package content and projections are observed on disk.
- Methods: example
- Derived from: `cli/update/advances-resolution-within-intent`
- Source: [`packages/core/workspace-features/src/lifecycle/update/refuses-undesired-extensions.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/refuses-undesired-extensions.spec.ts)

##### Update reinstall reacquires an accepted source without bypassing selection policies

- Requirement: `cli/update/reinstall-reacquires-accepted-content`
- Owner: `workspace-features`
- Statement: Root and typed updates with --reinstall shall reacquire already accepted external content even when its selected version is unchanged, for all seven extension types. Ordinary updates shall report unchanged resolutions without inspecting installed outputs. Reinstall shall preserve a present but inconsistent accepted tree and require recovery before replacement. Reinstall preview shall describe the same acquisition without writing workspace state. Preview and apply shall expose any known selection failure with its cause. A reinstall shall preserve desired constraints and Pack ownership, remain subject to release-age and publisher approval policies, and reject a candidate made stale by intervening material changes without overwriting them.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: example, decision-table
- Source: [`packages/core/workspace-features/src/lifecycle/update/reinstall-reacquires-accepted-content.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/reinstall-reacquires-accepted-content.spec.ts)

##### Update selects configured declarations within a bound identity

- Requirement: `cli/update/selects-configured-sources`
- Owner: `workspace-features`
- Statement: A typed update shall intersect its exact source selector with the union of distinct local names and globs, selecting only enabled direct declarations with a package source before expanding shared ownership and dependencies. It shall bind a selector once per invocation. Registry identity includes the effective endpoint and fully qualified name. A root update shall reject a local MCP connection label with guidance to preview the typed update, follow the bound endpoint for a Registry identity and refuse to substitute another Registry or replace a non-Registry source. A Git selector shall match only the same repository and every specified package path and ref, with each omitted component unconstrained. Invalid or unbound selectors shall fail distinctly from a valid empty selection. Neither preview nor execution shall acquire or change unrelated packages.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production source resolution and the desired graph consume the settings of a temporary workspace, with a counted Registry binding.
- Methods: decision-table, example
- Derived from: `source-resolution/locator-grammar-is-stable`
- Additional evidence: process via [`apps/cli-e2e/src/update-source-selection.e2e.test.ts`](../apps/cli-e2e/src/update-source-selection.e2e.test.ts) — Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.
- Source: [`packages/core/workspace-features/src/lifecycle/update/selector.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/selector.spec.ts)

##### Visibility reconciliation applies repository intent at the observed Registry revision

- Requirement: `cli/visibility/reconcile/applies-declared-repository-intent`
- Owner: `workspace-features`
- Statement: The visibility reconcile command shall require project-scoped manifest or workspace visibility intent and established Registry visibility, submit the effective intent with its source fingerprint as repository authority conditional on the observed revision, and report only the acknowledged transition.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production visibility reads authored manifests and settings from native temporary directories; the HTTP service port records Registry requests without a live service.
- Methods: example, contract
- Derived from: `apps/cli/src/root/visibility/handler.ts`, `AgentXM Registry API 0.1.0`
- Source: [`packages/core/workspace-features/src/publishing/visibility/reconcile-applies-declared-repository-intent.spec.ts`](../packages/core/workspace-features/src/publishing/visibility/reconcile-applies-declared-repository-intent.spec.ts)

##### Skill conformance is explicit regardless of authorship

- Requirement: `skills/lint/acquired-content-has-management-checks`
- Owner: `extension-content`
- Statement: When checking a Skill, AXM shall validate its management obligations regardless of authorship without emitting content-conformance findings unless explicitly configured; neither check shall modify the content.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/core/extension-content/src/lint/acquired-skills-have-management-checks.spec.ts`](../packages/core/extension-content/src/lint/acquired-skills-have-management-checks.spec.ts)

##### Resolution withholds a release that has not aged, unless it has an exception

- Requirement: `source-resolution/minimum-release-age-withholds-unaged-releases`
- Owner: `workspace-kernel`
- Statement: All release-age evaluations in one prepared candidate, including its child plans, shall use one cutoff. A previously accepted release admitted by the request may remain selected while it ages under the same publisher binding and shall never be reported as its own holdback. A Registry Pack exclusion applies to the members resolved through that Pack. A resolution shall never let an exception or a previously accepted version admit a release that its version request — `*` when absent — would not select, when it selects a release without an explicit version request it shall withhold a candidate that has not reached the configured minimum release age unless that candidate's identity matches a declared exception, and every withheld and every excepted candidate shall be reported with its eligibility time and, when excepted, its exception cause and scope.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production release-age configuration reads real project and user settings through native workspace services; candidate time and Registry responses remain controlled.
- Methods: decision-table, example
- Assumptions: A held release is refused before anything is written: cli/mutations-are-closure-atomic owns that a refused closure leaves the workspace unchanged, and cli/withheld-releases-name-recovery-from-the-emitting-command owns the wording and recovery routes the refusal names.
- Source: [`packages/core/workspace-kernel/src/resolution/release-age/minimum-release-age-withholds-unaged-releases.spec.ts`](../packages/core/workspace-kernel/src/resolution/release-age/minimum-release-age-withholds-unaged-releases.spec.ts)

##### Physical overlap never copies extension bytes back into their source

- Requirement: `workspace/acquisition/refuses-copy-source-overlap`
- Owner: `workspace-kernel`
- Statement: Before copying extension content, AXM shall refuse source and destination trees that physically coincide or contain one another, including directory aliases and a destination leaf link to the source, without modifying the source bytes or destination entries.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition resolves physical source and destination paths in native temporary directories; alias overlap refusal and unchanged bytes are observed on disk.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/acquisition/refuses-copy-source-overlap.spec.ts`](../packages/core/workspace-kernel/src/acquisition/refuses-copy-source-overlap.spec.ts)

##### Lock export describes accepted external resolutions without enrichment

- Requirement: `workspace/lock/export-accepted-resolutions`
- Owner: `workspace-features`
- Statement: AXM shall export strictly accepted external resolutions as deterministic CycloneDX JSON with exact source identities, recorded integrity, known Pack relationships and explicit incomplete coverage, without resolving sources or mutating workspace state.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: memory; selection: per-change
- Boundary rationale: The production serializer consumes decoded accepted resolutions without filesystem or network services; schema validation checks standard interoperability.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/lock-export.e2e.test.ts`](../apps/cli-e2e/src/lock-export.e2e.test.ts) — The packaged CLI exports recorded Registry identity with no installed content or credentials, emits directly parseable deterministic JSON in both output modes, and refuses an unsupported lock without changing workspace state.
- Source: [`packages/core/workspace-features/src/inspection/exports-accepted-resolutions.spec.ts`](../packages/core/workspace-features/src/inspection/exports-accepted-resolutions.spec.ts)

##### Selected workspaces capture native directory inputs once

- Requirement: `workspace/native-locations/captures-native-inputs-at-workspace-boundary`
- Owner: `workspace-kernel`
- Statement: AXM shall capture native directory overrides at the selected workspace boundary, share the captured values with readers and writers, and preserve configuration-source failures as typed failures before filesystem mutation.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/location-captures-native-inputs.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/location-captures-native-inputs.spec.ts)

##### Copied projections retire only the entries AXM can still prove it created

- Requirement: `workspace/native-locations/copied-directory-ownership`
- Owner: `workspace-kernel`
- Statement: When retiring a copied native projection, AXM shall require a valid creation receipt tied to the current directory identity, remove only unchanged receipt-listed files and empty unchanged receipt-listed directories, and preserve unowned additions, edits, replacements, and directories with absent or invalid receipts.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production copy ownership captures native directory identity and creation receipts; edits, replacements and retirement are observed against actual filesystem entries.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/settlement/copied-directory-ownership.spec.ts`](../packages/core/workspace-kernel/src/settlement/copied-directory-ownership.spec.ts)

##### Native location observations distinguish policy and reader evidence

- Requirement: `workspace/native-locations/reports-independent-policy-and-readers`
- Owner: `workspace-kernel`
- Statement: AXM shall report one physical ownership unit with all declared aliases, distinguish configured consumers from potential native readers and shared Skill policy, refresh region consumers after dependent instruction aliases are reconciled, observe a dangling link at a region reader path as a reader exactly when its link target addresses the region, even while the region file is missing, and otherwise as neither a reader nor an observation failure, retain conditional reader applicability as explicit uncertainty, preserve actual mutation state across duplicate consumers, distinguish completed removal from bounded retirement that retains user contents, and keep native availability unverified without runtime evidence.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production native-location observation resolves actual files and symbolic links, including dangling aliases and bounded copied-directory retirement.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/packs.e2e.test.ts`](../apps/cli-e2e/src/packs.e2e.test.ts) — Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.
- Source: [`packages/core/workspace-kernel/src/projection/native-artifact-locations.spec.ts`](../packages/core/workspace-kernel/src/projection/native-artifact-locations.spec.ts)

##### Native readers resolve only explicit scoped locations

- Requirement: `workspace/native-locations/resolves-declared-scope-and-captured-inputs`
- Owner: `workspace-kernel`
- Statement: AXM shall resolve native reader declarations independently of writer support, use the selected captured root for each scope, leave missing user locations unverified, and share captured directory overrides between writers and readers without asserting native runtime availability.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/core/workspace-kernel/src/agent-adapters/agents/scoped-native-readers.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/agents/scoped-native-readers.spec.ts)

##### Skills publish once per physical location including the shared location

- Requirement: `workspace/skills/physical-locations-include-shared-policy`
- Owner: `workspace-kernel`
- Statement: AXM shall include the shared .agents/skills location for enabled Skills independently of configured agents, group directory aliases that address the same physical location into one write with all configured consumers, and preserve separate entries whose distinct parents merely contain links to the same source.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Skill materialization reads native source trees and observes containment, copied content and physical paths in temporary directories.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/materialization/skill-locations.spec.ts`](../packages/core/workspace-kernel/src/materialization/skill-locations.spec.ts)

##### Skill retirement preserves remaining consumers and foreign leaf links

- Requirement: `workspace/skills/retains-physical-consumers-with-exact-link-proof`
- Owner: `workspace-kernel`
- Statement: When reconciling native Skill entries, AXM shall group aliases by physical parent and leaf, retain enabled entries required by any remaining primary or additional-path consumer or shared-location policy, and recognize storage link ownership only from the immediate link to that Skill's canonical source without following a foreign leaf chain. Native directories without bounded copy receipts remain unowned even when SKILL.md contains an AXM marker.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production consumer observation resolves real native projection entries and their physical ownership in temporary directories; native runtime availability remains unverified.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/projection/native-skill-consumers.spec.ts`](../packages/core/workspace-kernel/src/projection/native-skill-consumers.spec.ts)

##### Subagent output follows resolved native shape and its declaration's planned path

- Requirement: `workspace/subagents/native-locations-respect-shape-and-proof`
- Owner: `workspace-kernel`
- Statement: AXM shall place Subagent files under their resolved catalog directory without ownership text, preserve selected native configuration without inventing tool mappings or execution-policy defaults, judge currency by an input-only generation that every reader of one physical file shares and that dormant implementation edits do not change, record an unrecorded file whose bytes equal the render, refuse an unrecorded differing file unless replacement is explicitly requested, replace a recorded file when its inputs change even after a hand edit, and report native writing unsupported when a file or keyed surface has no verified representation rather than treating a filename as a directory or a slug as ownership.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Subagent location observation reads native files and aliases in temporary directories; it does not establish native agent runtime availability.
- Methods: example
- Additional evidence: platform via [`apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts`](../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts) — Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.
- Source: [`packages/core/workspace-kernel/src/projection/subagents/native-subagent-locations.spec.ts`](../packages/core/workspace-kernel/src/projection/subagents/native-subagent-locations.spec.ts)

##### Subagent resources bind to their owning package and participate in currency

- Requirement: `workspace/subagents/package-resources-retain-their-base`
- Owner: `workspace-kernel`
- Statement: AXM shall bind Codex instruction-file and OpenCode prompt-file references within the selected Subagent package, interpret native relative references from their definition directory and customized references from the package root, preserve their effective host meaning when projected, include selected resource contents in projection generation, and refuse missing, non-file, or package-escaping references without changing native files.
- Class: functional
- Role: experience
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production binding reads native files and symlinks from temporary packages and renders host definitions; these examples do not execute the native agents.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/projection/subagents/package-resources.spec.ts`](../packages/core/workspace-kernel/src/projection/subagents/package-resources.spec.ts)

#### Quality

##### Thirty locked extensions list within one second

- Requirement: `cli/list/ordinary-inventory-latency`
- Owner: `cli-e2e`
- Statement: On the recorded Linux reference host with a warm filesystem and an existing lockfile, cheap ordinary listing of 30 installed extensions shall complete in less than one second at the 95th percentile, including process startup, inventory observation, output, and exit.
- Class: quality (performance)
- Role: experience
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: binary; selection: platform-matrix
- Boundary rationale: Runs fresh processes of the compiled CLI against a workspace installed through sync; wall time includes startup and complete output collection.
- Methods: benchmark
- Derived from: `cli/list/ordinary-inventory-is-local`
- Assumptions: A Linux reference host is measured without concurrent build or test workloads; filesystem caches are warmed by three unmeasured invocations.
- Source: [`apps/cli-e2e/src/ordinary-inventory-latency.spec.ts`](../apps/cli-e2e/src/ordinary-inventory-latency.spec.ts)

#### Constraints

##### A sync check requires preview mode

- Requirement: `cli/sync/check-requires-preview`
- Owner: `cli`
- Statement: When sync is invoked with --fail-on-change without --preview, AXM shall reject the invocation as a usage error naming the supported spelling, before applying any workspace change.
- Class: constraint
- Role: experience
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The refusal is a grammar decision the adapter makes before any parser-independent workspace work begins; the exit status it maps to is owned by cli/exit-codes-match-published-reference and the machine envelope by cli/machine-errors-use-the-stable-envelope.
- Methods: example
- Derived from: `apps/cli/src/root/sync/handler.ts`
- Source: [`apps/cli/src/root/sync/check-requires-preview.spec.ts`](../apps/cli/src/root/sync/check-requires-preview.spec.ts)

##### All agents receive the same skill content

- Requirement: `skills/projection/no-per-agent-rendering`
- Owner: `workspace-features`
- Statement: AXM shall place the selected skill directory unchanged at every applicable agent destination and shall not render or translate its frontmatter, instructions, hooks, tool names, conditional text, or supporting files per agent.
- Class: constraint
- Role: experience
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example
- Source: [`packages/core/workspace-features/src/sync/skill-content-is-agent-independent.spec.ts`](../packages/core/workspace-features/src/sync/skill-content-is-agent-independent.spec.ts)

## Programmatic interfaces

### Goal: actionable-diagnostics

People and agents can understand invalid workspace state and recover it through ordinary commands without a repair workflow.

#### Functional

##### Parameter help distinguishes names, FQNs, selectors and query defaults

- Requirement: `cli/help/parameter-grammar-is-explicit`
- Owner: `cli`
- Statement: FQN help shall name the @owner/<plural-type>/<name> form. Type verbs shall name their subject and action, distinguish activation names or FQNs from uninstall names or globs, and state that creation names omit owners. Local show shall accept repeated exact names or identities, or explicitly selected paths or the complete inventory. Pack add and remove shall use a name slot for configured pack names or unique configured FQNs, with installed-member selection for add and declared-dependency selection for remove. Typed update shall state its omitted selection. Query shorthand help shall name its canonical metadata or lifecycle form and its unset defaults. Page cursors shall name continuation, token revoke shall use ID, and dependency qualifiers shall state only-with, required-when, implied or excluded inputs.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`, `machine-automation`, `knowledge-access`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Derived from: `cli/help/parameters-share-metadata`
- Source: [`apps/cli/src/root/help/parameter-grammar-is-explicit.spec.ts`](../apps/cli/src/root/help/parameter-grammar-is-explicit.spec.ts)

##### Hook import distinguishes the definition file from inline configuration

- Requirement: `cli/hooks/import-file-is-unambiguous`
- Owner: `cli`
- Statement: Hook import shall accept a source directory and destination extension, expose --file with default hooks.json for the source definition file, and reject --configuration. Inline --configuration shall remain available on hook install, configure, and test.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Source: [`apps/cli/src/root/hooks/import-file-is-unambiguous.spec.ts`](../apps/cli/src/root/hooks/import-file-is-unambiguous.spec.ts)

##### Lint distinguishes AXM-owned residue from genuinely undeclared agents

- Requirement: `cli/lint/distinguishes-owned-residue-from-undeclared-agents`
- Owner: `workspace-features`
- Statement: When a workspace still contains AXM-owned projections for an agent that is no longer declared, lint shall report that residue as stale projections and shall not report the agent as detected but undeclared.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Ownership is decided from the link a real agent directory entry carries into a canonical root, so a real workspace directory is the whole evidence this rule needs.
- Methods: example
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/distinguishes-owned-residue-from-undeclared-agents.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/distinguishes-owned-residue-from-undeclared-agents.spec.ts)

##### Lint findings identify the violated invariant and affected subject as facts

- Requirement: `cli/lint/findings-name-the-violated-invariant`
- Owner: `workspace-features`
- Statement: When lint reports a finding in machine output mode, the finding shall carry a stable rule identity, the affected subject, the deciding authority, the observed state, the expected invariant, and its location.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The finding's fact fields are fields of the feature's own machine document; the envelope that carries it to a consumer is the CLI's concern, not this rule's.
- Methods: contract
- Additional evidence: process via [`apps/cli-e2e/src/lint.e2e.test.ts`](../apps/cli-e2e/src/lint.e2e.test.ts) — Runs the real lint process against built workspaces and Git repositories, proving exit codes, human and machine channel output, git-index views, and untouched on-disk and staged state that the in-memory entry cannot observe.
- Source: [`packages/core/workspace-features/src/linting/document/findings-name-the-violated-invariant.spec.ts`](../packages/core/workspace-features/src/linting/document/findings-name-the-violated-invariant.spec.ts)

##### Local traces nest actual work under its operation

- Requirement: `cli/local-tracing-describes-operation-work`
- Owner: `cli`
- Statement: An explicitly activated local trace shall represent an invocation and its meaningful operation phases with correctly nested spans, distinguishing actual work from reuse, admission latency from proven contention, and complete Registry requests from header arrival without reporting every implementation helper. Automatic and explicit archive-cache pruning shall expose causal scan intervals with observed inventory and removal results; physical scan work shall retain its exact scan owner.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The real Effect OTLP exporter sends completed spans to a loopback HTTP receiver.
- Methods: example
- Additional evidence: binary via [`apps/cli-e2e/src/binary-local-tracing.e2e.test.ts`](../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts) — Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.
- Source: [`apps/cli/src/cli-runtime/local-tracing-describes-operation-work.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-describes-operation-work.spec.ts)

##### Local traces identify the dispatched command without its private operands

- Requirement: `cli/local-tracing-identifies-commands`
- Owner: `cli`
- Statement: An explicitly traced invocation shall identify the parser-validated command route, execution mode selected from parsed inputs, and semantic outcome using the registered command vocabulary, including built-in and failing dispatch paths, without recording private operands.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The production parser and dispatcher traverse the real command tree with production runtime services and a recording Output; the tracer records emitted command facts without asserting OTLP delivery.
- Methods: decision-table, example
- Source: [`apps/cli/src/cli-runtime/local-tracing-identifies-commands.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-identifies-commands.spec.ts)

##### Trace inspection verifies diagnostic evidence independently of product success

- Requirement: `cli/local-tracing-inspects-complete-evidence`
- Owner: `cli`
- Statement: Local trace inspection shall certify an invocation only when the received command identity, selected span set, and typed aggregate facts agree with completed producer accounting and supplied independent work and ownership expectations, preserving unmeasured counters as unknown, excluding unadmitted receiver fields, and refusing incomplete or inconsistent evidence.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The production inspector validates controlled receipt and receiver documents against independent fixture expectations; these cases prove verification decisions, not actual Seq ingestion or complete producer coverage.
- Methods: example
- Source: [`apps/cli/src/cli-runtime/local-tracing-inspects-complete-evidence.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-inspects-complete-evidence.spec.ts)

##### Diagnostic receipts distinguish completed production from trace identity

- Requirement: `cli/local-tracing-records-producer-completion`
- Owner: `cli`
- Statement: An explicitly requested local trace receipt shall identify disabled or incomplete capture and completed production with its admitted command route and exact retained span set, explicit detail selection and complete aggregate payload multiset separately from product success and collector delivery, recording diagnostic losses without changing the product outcome.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The real OTLP exporter sends to a loopback receiver and the invocation owns a real exclusive receipt file.
- Methods: example
- Source: [`apps/cli/src/cli-runtime/local-tracing-records-producer-completion.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-records-producer-completion.spec.ts)

##### Sync identifies the shared output that needs updating

- Requirement: `cli/sync/reports-aggregate-projection-drift-at-unit-precision`
- Owner: `workspace-features`
- Statement: When an aggregate projection like an instruction file's rules or knowledge region drifts, a sync preview for the whole workspace, for one contributing extension, or for the contributors' type shall report it as stale or missing at the owning managed unit and region, and shall not attribute the cause to any individual contributing extension; applying that selection shall regenerate the whole region from every contributor, and when another contributor lacks accepted state the region shall stay blocked and unchanged. Drift shall be judged from the recorded generation of the region's inputs, so a hand edit inside a region alone shall not be reported as drift; when a rewrite is planned, the preview shall state for the region whether the bytes it replaces match what AXM last wrote or were modified since, without writing the lockfile.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`, `machine-automation`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: decision-table, contract, example
- Additional evidence: process via [`apps/cli-e2e/src/packs.e2e.test.ts`](../apps/cli-e2e/src/packs.e2e.test.ts) — Runs pack authoring, membership editing, publish, install, and uninstall through the real CLI process against a file Registry, proving argv parsing, exit codes, and on-disk manifest and workspace state that in-memory execution cannot observe, including the exact Rules region two packs compose; how sync previews, repairs, and preserves it, including regenerating a deleted canonical file beside its alias link; and that a foreign dangling reader link leaves a current workspace unchanged.
- Source: [`packages/core/workspace-features/src/sync/reports-aggregate-projection-drift-at-unit-precision.spec.ts`](../packages/core/workspace-features/src/sync/reports-aggregate-projection-drift-at-unit-precision.spec.ts)

##### A Registry operation runs only on a transport that implements it

- Requirement: `registry/operations-require-supported-transport`
- Owner: `registry-client`
- Statement: AXM shall serve reads, discovery, publication, and visibility from both http(s) and file Registries, and shall refuse lifecycle management and authentication against a file Registry with a typed unsupported-operation result naming the operation and the Registry, before any request, credential, or filesystem change.
- Class: functional
- Role: interface
- Product goals: `actionable-diagnostics`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/supporting/registry-client/src/capabilities.ts`
- Open questions: Whether a file Registry should later implement lifecycle management is undecided; this delivery refuses it.
- Additional evidence: process via [`apps/cli-e2e/src/registry-service-origin.e2e.test.ts`](../apps/cli-e2e/src/registry-service-origin.e2e.test.ts) — Only a real invocation against a controlled HTTP origin shows the settings-selected default Registry reaching the wire, an invalid selection being refused before any credential is read or request leaves the process, and a file Registry refusing lifecycle and authentication commands.
- Source: [`packages/supporting/registry-client/src/operations-require-supported-transport.spec.ts`](../packages/supporting/registry-client/src/operations-require-supported-transport.spec.ts)

### Goal: agent-interoperability

Configured extensions realize correctly and completely for every configured coding agent's native surfaces.

#### Functional

##### Agent catalog claims preserve uncertainty, conditions, and evidence boundaries

- Requirement: `agents/catalog/preserves-qualified-support-and-evidence`
- Owner: `extension-model`
- Statement: When publishing agent capability claims, AXM shall distinguish unknown native availability from documented absence, qualify conditional and manual installation, preserve the scope of product and edition research, and report source review separately from attributable execution verification.
- Class: functional
- Role: interface
- Product goals: `agent-interoperability`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Limitation: Controlled catalog claims establish reporting semantics, not current vendor behavior or actual vendor execution. Retires when: Attach separately attributable source and vendor runtime evidence to the claims being published.
- Source: [`packages/core/extension-model/src/unstable/agent-capabilities/reference.spec.ts`](../packages/core/extension-model/src/unstable/agent-capabilities/reference.spec.ts)

##### Subagent render inspection compiles one runtime without writing state

- Requirement: `cli/subagents/show/renders-selected-runtime-without-mutation`
- Owner: `workspace-features`
- Statement: When subagents show selects --render for a catalog runtime, AXM shall compile the package's selected implementation for that runtime and scope, even if the runtime is not configured, reporting its mode, native identity, source dependencies, output paths and complete output content. Unsupported placement or implementation shall be reported explicitly. Render inspection shall not change package content, configuration, lock state, receipts or native files.
- Class: functional
- Role: interface
- Product goals: `agent-interoperability`, `actionable-diagnostics`, `machine-automation`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The query runs with real canonical files and workspace services; complete before/after snapshots observe read-only behavior without process or network effects.
- Methods: example, decision-table
- Derived from: `cli/type-shows-report-source-and-version`
- Source: [`packages/core/workspace-features/src/inspection/show/render-subagent.spec.ts`](../packages/core/workspace-features/src/inspection/show/render-subagent.spec.ts)

##### Hook extensions declare explicit native implementations with complete file references

- Requirement: `extensions/hooks/declare-unambiguous-native-implementations`
- Owner: `extension-model`
- Statement: A Hook extension shall identify native implementations and bindings uniquely, preserve exact native events and combined decision requirements, reference only declared configuration and safe package files, and select an implementation only when target constraints identify it unambiguously while reporting unknown host facts as conditions.
- Class: functional
- Role: interface
- Product goals: `agent-interoperability`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/extension-model/src/unstable/hooks/native-implementations.spec.ts`](../packages/core/extension-model/src/unstable/hooks/native-implementations.spec.ts)

##### Subagent extensions declare a portable core or complete native implementations

- Requirement: `subagents/extensions-declare-explicit-implementations`
- Owner: `extension-model`
- Statement: A subagent extension shall declare a described portable core or at least one complete native implementation, permit customization only with a core, identify implementations by canonical agent identity, and reject obsolete fallback and override contracts, reserved customization fields, and unsafe compile-time source paths.
- Class: functional
- Role: interface
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Supersedes: `subagents/packages-declare-explicit-implementations`
- Source: [`packages/core/extension-model/src/unstable/subagents/explicit-implementations.spec.ts`](../packages/core/extension-model/src/unstable/subagents/explicit-implementations.spec.ts)

##### Subagent selection composes only explicit customization and keeps native definitions complete

- Requirement: `subagents/selection-keeps-native-implementations-independent`
- Owner: `extension-content`
- Statement: AXM shall select a target's complete native implementation without merging the portable core, otherwise apply only its explicit instruction append or replacement and native configuration to the core, report unsupported when neither exists, and identify only the selected implementation's compile-time dependencies.
- Class: functional
- Role: interface
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/core/extension-content/src/content/subagent-selection.spec.ts`](../packages/core/extension-content/src/content/subagent-selection.spec.ts)

#### Quality

##### Every subagent implementation source remains inside its complete package

- Requirement: `subagents/package-references-stay-contained-and-complete`
- Owner: `extension-content`
- Statement: AXM shall validate every declared subagent source as a contained regular file, reject escaped and missing sources, and require all sources to survive publication filtering even when an implementation is not selected for the current workspace.
- Class: quality (security)
- Role: interface
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Real filesystem resolution proves symlink containment and regular-file requirements; filtered archive entries prove publication completeness.
- Methods: example
- Source: [`packages/core/extension-content/src/content/subagent-package-boundary.spec.ts`](../packages/core/extension-content/src/content/subagent-package-boundary.spec.ts)

### Goal: authoring-and-creation

Extension authors can create, evolve, and version workspace-authored extensions with explicit authority transitions.

#### Functional

##### Creation commands share their discovery summary input

- Requirement: `cli/new/creation-inputs-are-consistent`
- Owner: `cli`
- Statement: All seven type-specific new commands shall expose one optional string --description, described as Short registry-facing summary shown in listings and search results. Only rules new shall accept --title.
- Class: functional
- Role: interface
- Product goals: `authoring-and-creation`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: contract
- Source: [`apps/cli/src/root/shared/creation-inputs-are-consistent.spec.ts`](../apps/cli/src/root/shared/creation-inputs-are-consistent.spec.ts)

##### A companion package names an ecosystem package identity, never a pinned version

- Requirement: `package-identity/companion-packages-are-identities-not-pins`
- Owner: `extension-model`
- Statement: A companion package shall be declared by a versionless package identity, and a declaration that pins a version shall be refused with guidance toward the compatibility range.
- Class: functional
- Role: interface
- Product goals: `authoring-and-creation`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/extension-model/src/unstable/package-urls/companion-packages-are-identities-not-pins.spec.ts`](../packages/core/extension-model/src/unstable/package-urls/companion-packages-are-identities-not-pins.spec.ts)

##### Companion packages and their compatibility ranges name a supported package ecosystem

- Requirement: `package-identity/companion-packages-use-a-supported-ecosystem`
- Owner: `extension-model`
- Statement: A companion package identity and its compatibility range shall each name a supported concrete package ecosystem, and a declaration naming a generic version scheme or an ecosystem the product does not support shall be refused with guidance naming that ecosystem.
- Class: functional
- Role: interface
- Product goals: `authoring-and-creation`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Derived from: `package-identity/companion-packages-are-identities-not-pins`, `package-identity/compatibility-ranges-match-the-package-ecosystem`
- Source: [`packages/core/extension-model/src/unstable/package-urls/companion-packages-use-a-supported-ecosystem.spec.ts`](../packages/core/extension-model/src/unstable/package-urls/companion-packages-use-a-supported-ecosystem.spec.ts)

##### A companion compatibility range is a well-formed vers range with at least one plain constraint

- Requirement: `package-identity/compatibility-ranges-are-well-formed`
- Owner: `extension-model`
- Statement: A companion compatibility range shall be a vers range with the vers prefix, an ecosystem scheme, and at least one plain constraint, and a range that omits the prefix, carries no constraint, is wildcard-only, or percent-encodes its constraints shall be refused with guidance naming the flaw.
- Class: functional
- Role: interface
- Product goals: `authoring-and-creation`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Derived from: `package-identity/compatibility-ranges-match-the-package-ecosystem`
- Source: [`packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-are-well-formed.spec.ts`](../packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-are-well-formed.spec.ts)

##### A companion compatibility range names the same ecosystem as its package identity

- Requirement: `package-identity/compatibility-ranges-match-the-package-ecosystem`
- Owner: `extension-model`
- Statement: A companion declaration that carries a compatibility range shall be accepted only when the range names the same package ecosystem as the package identity, and a mismatched pair shall be refused with guidance naming both ecosystems.
- Class: functional
- Role: interface
- Product goals: `authoring-and-creation`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-match-the-package-ecosystem.spec.ts`](../packages/core/extension-model/src/unstable/package-urls/compatibility-ranges-match-the-package-ecosystem.spec.ts)

### Goal: extension-adoption

People and agents can find, install, update, and remove reusable extensions across coding agents through dependable product surfaces.

#### Functional

##### MCP distribution and binding inputs belong to MCP installation

- Requirement: `cli/install/mcp-inputs-belong-to-typed-route`
- Owner: `cli`
- Statement: Root install shall reject the MCP-specific --bind, --bind-env, --distribution, --native-oauth, and --as options, while mcps install shall accept them. Root install shall accept the --mcp-server source selector; this selector identifies extensions to install without configuring their native bindings.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Source: [`apps/cli/src/root/install/mcp-inputs-belong-to-typed-route.spec.ts`](../apps/cli/src/root/install/mcp-inputs-belong-to-typed-route.spec.ts)

##### Installation requires an explicit source

- Requirement: `cli/install/requires-explicit-source`
- Owner: `cli`
- Statement: Root install and all seven type-specific install commands shall require a source and shall reject --reinstall. They shall acquire from that explicit source, rather than treating source omission as a configured workspace sweep. Help shall describe source acquisition and show required source usage.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Source: [`apps/cli/src/root/install/requires-explicit-source.spec.ts`](../apps/cli/src/root/install/requires-explicit-source.spec.ts)

##### Product activity events represent usable outcomes

- Requirement: `cli/telemetry/product-activity-events-represent-usable-outcomes`
- Owner: `cli`
- Statement: When an operator opts in to usage telemetry, an eligible applied product activity shall emit one linked start and finish lifecycle, shall mark activation only after a real usable install or enabling configuration changed durable state, shall exclude preview, no-op, cancellation, failure, and publication from consumer activation, and shall not let a retry reset the cohort boundary.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `privacy-and-consent`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table, example
- Derived from: `system/security/telemetry-consent-and-precedence`
- Source: [`apps/cli/src/cli-runtime/product-activity-telemetry.spec.ts`](../apps/cli/src/cli-runtime/product-activity-telemetry.spec.ts)

##### An applied update points to the installed changelog's entries

- Requirement: `cli/update/points-to-the-installed-changelog`
- Owner: `workspace-features`
- Statement: After an applied update moves an installed package of any kind from a known version to a newer one whose package root has a CHANGELOG.md, AXM shall report on that row the file's workspace path and the versions after the previous version, up to and including the new one, that have entries there, in the file's order, an empty list when none does, and never text taken from the file; a preview and a row without a previous version or a root CHANGELOG.md shall report no changelog.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `machine-automation`, `privacy-and-consent`
- Boundary: platform; selection: per-change
- Boundary rationale: Production update, acquisition and settlement services install from a file Registry into a native temporary workspace, and the pointer reads the acquired package's changelog from disk.
- Methods: example
- Derived from: `apps/cli/help/topics/machine-output.md`, `apps/cli/help/topics/basic-usage.md`, `packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.spec.ts`
- Assumptions: Coding agents read update output, so publisher prose placed there would enter their context; the installed file is already on disk at the reported path.
- Source: [`packages/core/workspace-features/src/lifecycle/update/points-to-the-installed-changelog.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/points-to-the-installed-changelog.spec.ts)

##### View can return one selected metadata field

- Requirement: `cli/view/returns-the-selected-field`
- Owner: `cli`
- Statement: When a caller selects a supported extension metadata field, AXM shall return that field's bare value alone in its machine result; when the selected field is not a reportable field, or the extension carries no value for it, AXM shall refuse the request without emitting a successful result.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: decision-table, example
- Derived from: `apps/cli/src/root/view/handler.ts`, `cli/view/reports-missing-targets-and-fields`
- Source: [`apps/cli/src/root/view/returns-the-selected-field.spec.ts`](../apps/cli/src/root/view/returns-the-selected-field.spec.ts)

##### Git and path discovery recognize every extension manifest

- Requirement: `extension-discovery/all-manifest-kinds-from-git-and-path`
- Owner: `workspace-kernel`
- Statement: Git and path source discovery shall find every extension type defined by the manifest policy, including distinct native manifests co-located at one complete package root, shall keep portable SKILL.md as the only manifest-free convention, shall omit workspace entries whose distribution intent is false, and shall refuse duplicate declared identities.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The Git case clones a real committed repository through the production acquisition boundary, with and without inherited editor and pager settings, while the path case reads the same fixture directly; all then use the shared manifest finder.
- Methods: decision-table, example
- Derived from: `extension-installability/source-family-policy-is-total`
- Source: [`packages/core/workspace-kernel/src/sources/discovers-all-manifest-kinds-from-git-and-path.spec.ts`](../packages/core/workspace-kernel/src/sources/discovers-all-manifest-kinds-from-git-and-path.spec.ts)

##### Broad source discovery skips tool caches without hiding explicit roots

- Requirement: `extension-discovery/broad-scans-skip-tool-caches`
- Owner: `workspace-kernel`
- Statement: When discovering extension packages from a source, AXM shall omit .nx cache trees from broad convention scans and shall still discover a package when its directory is explicitly selected as the source root.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production source discovery traverses native temporary workspace directories; real cache and authored roots distinguish which content is visited.
- Methods: example
- Derived from: `extension-discovery/all-manifest-kinds-from-git-and-path`
- Source: [`packages/core/workspace-kernel/src/sources/broad-discovery-skips-tool-caches.spec.ts`](../packages/core/workspace-kernel/src/sources/broad-discovery-skips-tool-caches.spec.ts)

##### A canonical extension name always parses back to the identity that produced it

- Requirement: `extension-identity/canonical-names-round-trip`
- Owner: `extension-model`
- Statement: A fully qualified name or owner handle produced from an extension identity shall parse back to exactly that identity.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: property, example
- Source: [`packages/core/extension-model/src/unstable/extensions/canonical-names-round-trip.spec.ts`](../packages/core/extension-model/src/unstable/extensions/canonical-names-round-trip.spec.ts)

##### Owner input that differs only by whitespace or letter case normalizes to the canonical handle

- Requirement: `extension-identity/owner-input-normalizes-to-the-canonical-handle`
- Owner: `extension-model`
- Statement: Owner input that differs from a canonical owner handle only by surrounding whitespace or letter case shall normalize to that canonical lower-case handle.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`
- Boundary: memory; selection: per-change
- Methods: property, example
- Derived from: `extension-identity/canonical-names-round-trip`
- Source: [`packages/core/extension-model/src/unstable/extensions/owner-input-normalizes-to-the-canonical-handle.spec.ts`](../packages/core/extension-model/src/unstable/extensions/owner-input-normalizes-to-the-canonical-handle.spec.ts)

##### An extension reference is a fully qualified name with an optional version constraint

- Requirement: `extension-identity/references-are-a-name-with-an-optional-constraint`
- Owner: `extension-model`
- Statement: An extension reference shall identify exactly the extension its fully qualified name identifies regardless of any appended version constraint, and a reference whose appended constraint is not a valid version constraint shall be rejected with guidance naming the version constraint.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: property, example
- Derived from: `extension-identity/canonical-names-round-trip`, `extension-identity/malformed-names-are-rejected`
- Source: [`packages/core/extension-model/src/unstable/extensions/references-are-a-name-with-an-optional-constraint.spec.ts`](../packages/core/extension-model/src/unstable/extensions/references-are-a-name-with-an-optional-constraint.spec.ts)

##### Every extension type decides installability for every source family

- Requirement: `extension-installability/source-family-policy-is-total`
- Owner: `extension-model`
- Statement: Installability by source family shall be a total policy over every extension type, and every extension type shall be installable from Git, registry, path, workspace, and HTTPS archive sources; skill documents and discovery indexes shall remain skill-specific.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Source: [`packages/core/extension-model/src/unstable/extensions/installability-by-source-family-is-total.spec.ts`](../packages/core/extension-model/src/unstable/extensions/installability-by-source-family-is-total.spec.ts)

##### Every extension type records every source-family lifecycle outcome

- Requirement: `extension-lifecycle/type-family-operation-conformance-is-total`
- Owner: `workspace-features`
- Statement: The lifecycle conformance suite shall execute every extension type by source family by operation cell, shall record supported, unsupported by design, or blocked, and every unsupported cell shall name its design decision.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The source fixtures are hermetic: Registry is file-backed, Git is a local bare repository, path and workspace are temporary directories, and no network host participates.
- Methods: decision-table, invariant
- Derived from: `extension-installability/source-family-policy-is-total`, `extension-discovery/all-manifest-kinds-from-git-and-path`
- Source: [`packages/core/workspace-features/src/lifecycle/source-family-conformance.spec.ts`](../packages/core/workspace-features/src/lifecycle/source-family-conformance.spec.ts)

##### Hook configuration preserves typed values and symbolic secrets

- Requirement: `extensions/hooks/resolve-typed-consumer-configuration`
- Owner: `extension-model`
- Statement: AXM shall validate Hook consumer configuration against author declarations, apply explicit consumer values before defaults without modifying package source, reject unknown keys and missing required or invalid values, and preserve secret values exclusively as symbolic environment references without resolving them.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts) — The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.
- Source: [`packages/core/extension-model/src/unstable/hooks/configuration.spec.ts`](../packages/core/extension-model/src/unstable/hooks/configuration.spec.ts)

##### Skill publication separates publisher identity from unchanged upstream content

- Requirement: `extensions/publishing/skill-envelope-keeps-upstream-content`
- Owner: `extension-content`
- Statement: Skill distribution admission shall validate publisher identity and version in the package envelope independently of the upstream SKILL.md display name and metadata, require the skill payload, and return the submitted archive unchanged; cosmetic authoring conformance shall not be an ingest requirement. Contained relative links, including cycles, shall remain payload; escaping links and ambiguous extraction topology shall be refused.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/extension-content/src/packaging/skill-envelope-keeps-upstream-content.spec.ts`](../packages/core/extension-content/src/packaging/skill-envelope-keeps-upstream-content.spec.ts)

##### Pack and MCP installs use the shared source grammar

- Requirement: `install/pack-and-mcp-use-shared-source-resolution`
- Owner: `workspace-features`
- Statement: Pack and MCP extension install shall resolve Registry, Git, and path locators through the shared source resolver, shall persist accepted external source authority, and shall reject unsupported per-type settings sources during schema parsing.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The examples execute real local package discovery, planning, materialization, settings writes, lock writes, postconditions, and repeated MCP source admission through the public install use case.
- Methods: example, invariant
- Derived from: `extension-installability/source-family-policy-is-total`, `extension-discovery/all-manifest-kinds-from-git-and-path`
- Source: [`packages/core/workspace-features/src/lifecycle/install/pack-and-mcp-install-use-shared-source-resolution.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/pack-and-mcp-install-use-shared-source-resolution.spec.ts)

##### Selected plugin MCP connections preserve declared transport and literal configuration

- Requirement: `mcps/activation/plugin-mcps-preserve-selected-transport`
- Owner: `workspace-kernel`
- Statement: AXM shall read a selected MCP connection from its unchanged plugin package, preserve its explicitly declared remote transport and literal portable headers in native projection, and report unsupported activation without changing unrelated components. Plugin configuration paths shall remain within the retained package. Portable remote endpoints shall meet the Agent Plugins 1.0 URL and header constraints.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Real plugin files and physical paths establish package containment; native target plans expose transport and header semantics.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/plugin-mcps-preserve-selected-transport.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/plugin-mcps-preserve-selected-transport.spec.ts)

##### Git and path Packs inherit members from one source view

- Requirement: `packs/source-inherited-members-share-one-source-view`
- Owner: `workspace-kernel`
- Statement: A Git or path Pack shall resolve sourceless members by declared identity from the same source view as the Pack, shall refuse ambiguous identities, and shall record the Pack's immutable resolution and member identities in accepted lock authority.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The Git example clones one committed fixture through the production provider and compares the accepted commit on the Pack with its captured member candidate; the path example expands that captured source view without reacquisition.
- Methods: example, invariant
- Derived from: `extension-discovery/all-manifest-kinds-from-git-and-path`
- Source: [`packages/core/workspace-kernel/src/resolution/packs-inherit-members-from-one-source-view.spec.ts`](../packages/core/workspace-kernel/src/resolution/packs-inherit-members-from-one-source-view.spec.ts)

##### External skill discovery preserves source selection and payload boundaries

- Requirement: `skills/acquisition/external-skills-keep-source-boundaries`
- Owner: `workspace-kernel`
- Statement: When discovering external skills, AXM shall recognize conventional and nested skill directories regardless of descriptive frontmatter, distinguish same-name candidates by source path, honor exact source-path selection, and stop discovery at each skill payload boundary.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Real directory trees establish conventional discovery, exact path selection, and stopping at payload boundaries through the public source-discovery entry.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/sources/external-skills-keep-source-boundaries.spec.ts`](../packages/core/workspace-kernel/src/sources/external-skills-keep-source-boundaries.spec.ts)

##### Local plugin marketplace members retain their dialect's selection rules

- Requirement: `skills/acquisition/plugin-marketplaces-select-local-members`
- Owner: `workspace-kernel`
- Statement: AXM shall discover local members of supported Claude, Codex, and Cursor marketplaces within the source boundary, retain each member's package root independently from its selected skill paths, and record the marketplace declaration separately from upstream payloads. Claude root marketplace selections shall suppress default skill discovery, ordinary Claude additions shall augment it, and Cursor manifest declarations shall override marketplace fields and default discovery. Conflicting Claude strict declarations, malformed local source declarations, escaping local members, and Cursor marketplace manifests larger than 10 MB shall be refused. Unselected remote entries shall not trigger acquisition; a request naming such an unsupported entry shall explain how to install its source directly.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Real directories and links establish package containment and source-relative selection through the public discovery API.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/sources/plugin-marketplaces-select-local-members.spec.ts`](../packages/core/workspace-kernel/src/sources/plugin-marketplaces-select-local-members.spec.ts)

##### Plugin skill discovery retains package context and declared layout

- Requirement: `skills/acquisition/plugin-skills-respect-package-layout`
- Owner: `workspace-kernel`
- Statement: When discovering skills from a supported plugin manifest, AXM shall retain the package root and selected component paths, discover Agent Plugins 1.0 skills only from immediate children of skills, augment Claude's default skill directory with declared paths, apply Cursor's replacement paths and Codex's recursive explicit-root discovery separately from Claude's defaults, validate Agent Plugins core manifest fields by their declared JSON types and name constraints without imposing semantic-version or URL formats on descriptive metadata, and refuse declared skill paths that escape the package.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Real files and symlinks establish manifest interpretation and physical containment through public discovery.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/sources/plugin-skills-respect-package-layout.spec.ts`](../packages/core/workspace-kernel/src/sources/plugin-skills-respect-package-layout.spec.ts)

##### Hosted Git syntax expands to self-describing Git locators

- Requirement: `source-resolution/locator-grammar-is-stable`
- Owner: `workspace-kernel`
- Statement: Hosted Git shorthand and browser URLs shall expand to one self-describing Git locator; HTTPS, SSH, Git, and SCP clone addresses shall require no host configuration; registry aliases alone shall remain configured sources.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: decision-table, property, example
- Limitation: This grammar specification proves expansion and classification without contacting a Git remote. Retires when: The CLI end-to-end suite exercises each transport against controlled Git remotes.
- Additional evidence: process via [`apps/cli-e2e/src/http-registry.e2e.test.ts`](../apps/cli-e2e/src/http-registry.e2e.test.ts) — Publishes, installs, and updates over a real HTTP registry transport — bearer-token auth headers, PUT uploads, immutable version and holdback semantics, no upload when the authoritative preview does not admit every candidate, and registry-form locator resolution with file:// parity — plus release-age-gated advancement, explicit bypass, and no-op exit codes that the in-memory file-registry harness cannot observe.
- Source: [`packages/core/workspace-kernel/src/sources/locator-grammar-is-stable.spec.ts`](../packages/core/workspace-kernel/src/sources/locator-grammar-is-stable.spec.ts)

##### Generic Git source locators retain selected package paths and revisions

- Requirement: `sources/git/retained-package-paths-roundtrip`
- Owner: `workspace-kernel`
- Statement: AXM shall preserve a selected repository-relative package path and requested revision when serializing and resolving a Git source hosted outside the built-in forge grammars. It shall reject malformed or escaping package selectors before acquisition.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: The public source parser and printer determine the identity passed to acquisition.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/sources/retained-package-paths-roundtrip.spec.ts`](../packages/core/workspace-kernel/src/sources/retained-package-paths-roundtrip.spec.ts)

##### Combining version constraints keeps every contributor's limits or reports the combination unsatisfiable

- Requirement: `version-constraints/constraint-intersection-preserves-every-limit`
- Owner: `extension-model`
- Statement: When version constraints from several contributors are combined, the combined constraint shall accept a version exactly when every contributor accepts it, and a combination that no version satisfies or that includes an invalid contributor shall be reported as unsatisfiable.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: property, example
- Source: [`packages/core/extension-model/src/unstable/version-constraints/constraint-intersection-preserves-every-limit.spec.ts`](../packages/core/extension-model/src/unstable/version-constraints/constraint-intersection-preserves-every-limit.spec.ts)

##### A version constraint accepts exactly the versions its semver range allows

- Requirement: `version-constraints/range-satisfaction-follows-semver`
- Owner: `extension-model`
- Statement: A version constraint shall be accepted only as a valid semver range and shall match a version exactly when semver allows it, an absent constraint on a Registry version shall admit exactly the versions `*` admits — every stable version and no prerelease — and an exact version shall be accepted only in strict semver form with no leading v, missing part, or leading zero and shall admit only itself.
- Class: functional
- Role: interface
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: property, decision-table, example
- Source: [`packages/core/extension-model/src/unstable/version-constraints/range-satisfaction-follows-semver.spec.ts`](../packages/core/extension-model/src/unstable/version-constraints/range-satisfaction-follows-semver.spec.ts)

### Goal: knowledge-access

People and agents can discover concepts, commands, and contracts from the surface they are already using.

#### Functional

##### Discovery capabilities describe the supported query contract

- Requirement: `cli/knowledge/concepts/capabilities/publishes-discovery-capabilities`
- Owner: `workspace-features`
- Statement: When reporting Knowledge discovery capabilities, AXM shall identify its query grammar, supported operations and fields, output contract, cursor validity, and output limits consistently with the discovery commands.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`, `apps/cli/help/topics/knowledge.md`
- Supersedes: `cli/knowledge/concepts/status/publishes-discovery-capabilities`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/capabilities/publishes-discovery-capabilities.spec.ts`](../packages/core/workspace-features/src/knowledge-query/capabilities/publishes-discovery-capabilities.spec.ts)

##### Query and search accept the published result limits

- Requirement: `cli/knowledge/concepts/enforces-published-result-limits`
- Owner: `workspace-features`
- Statement: When a Knowledge query or search selects a result limit, AXM shall accept only whole-number limits from 1 through 100 and return no more than that many concepts on a page.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/knowledge.md`, `packages/core/workspace-features/src/knowledge-query/query/request.ts`
- Source: [`packages/core/workspace-features/src/knowledge-query/query/enforces-published-result-limits.spec.ts`](../packages/core/workspace-features/src/knowledge-query/query/enforces-published-result-limits.spec.ts)

##### Get preserves source content and revision identity

- Requirement: `cli/knowledge/concepts/get/returns-source-backed-document`
- Owner: `workspace-features`
- Statement: When retrieving an installed Knowledge concept, AXM shall return its display title, complete frontmatter, and body with source-backed bundle, content, and projection revision identity, including the exact source document when raw output is requested.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Knowledge queries discover and read authored documents from a native temporary workspace, including filesystem containment and unchanged content.
- Methods: example
- Derived from: `apps/cli/help/topics/knowledge.md`, `apps/cli-e2e/src/knowledge.e2e.test.ts`, `packages/core/workspace-features/src/knowledge-query/knowledge-index.test.ts`, `knowledge/inspection/titles-prefer-frontmatter`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`packages/core/workspace-features/src/knowledge-query/get/returns-source-backed-document.spec.ts`](../packages/core/workspace-features/src/knowledge-query/get/returns-source-backed-document.spec.ts)

##### Query passage bounds follow the published discovery limits

- Requirement: `cli/knowledge/concepts/query/enforces-published-query-bounds`
- Owner: `workspace-features`
- Statement: When a Knowledge query selects passage bounds, AXM shall accept only whole-number passage limits from 0 through 10 and passage lengths from 1 through 2000.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`, `apps/cli/help/topics/knowledge.md`
- Source: [`packages/core/workspace-features/src/knowledge-query/query/enforces-published-query-bounds.spec.ts`](../packages/core/workspace-features/src/knowledge-query/query/enforces-published-query-bounds.spec.ts)

##### One query route accepts text and filters

- Requirement: `cli/knowledge/concepts/query/uses-one-text-and-filter-route`
- Owner: `cli`
- Statement: Knowledge concept discovery shall expose one query route with an optional expression plus typed filters and describe expression syntax, field assignment, JSON Pointer properties and supported filter fields through help with a Knowledge topic link.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Derived from: `cli/knowledge/concepts/query/matches-lexical-query`, `cli/knowledge/concepts/query/combines-typed-filters`
- Additional evidence: process via [`apps/cli-e2e/src/knowledge.e2e.test.ts`](../apps/cli-e2e/src/knowledge.e2e.test.ts) — Exercises Knowledge argument parsing, source capture, versioned result documents, cursor continuation, conditional retrieval, and lifecycle visibility across real CLI processes.
- Source: [`apps/cli/src/root/knowledge/concepts/query-is-the-discovery-route.spec.ts`](../apps/cli/src/root/knowledge/concepts/query-is-the-discovery-route.spec.ts)

##### Related traversal validates its depth limit

- Requirement: `cli/knowledge/concepts/related/enforces-published-depth-bounds`
- Owner: `workspace-features`
- Statement: When a caller selects a Knowledge relationship traversal depth, AXM shall accept only whole-number depths from one through three.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `packages/core/workspace-features/src/knowledge-query/knowledge-capabilities.ts`, `apps/cli/src/root/knowledge/concepts/related.ts`
- Source: [`packages/core/workspace-features/src/knowledge-query/graph/enforces-published-depth-bounds.spec.ts`](../packages/core/workspace-features/src/knowledge-query/graph/enforces-published-depth-bounds.spec.ts)

##### The command reference reflects the released CLI

- Requirement: `cli/reference-asset-reflects-command-tree`
- Owner: `cli`
- Statement: Each AXM release shall provide a deterministic, schema-versioned command-reference document containing every registered command and its CLI-owned names, aliases, descriptions, examples, arguments, options and choices, and generation shall fail when required command metadata is missing.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `machine-automation`
- Boundary: repository; selection: per-change
- Boundary rationale: The default execution reads committed generated reference and schema artifacts and compares them with the registered command tree and production generator.
- Methods: contract, example
- Derived from: `cli/command-help-is-complete`
- Source: [`apps/cli/src/cli-reference-asset-reflects-command-tree.spec.ts`](../apps/cli/src/cli-reference-asset-reflects-command-tree.spec.ts)

##### Knowledge diagnostics separate OKF conformance from profile and safety checks

- Requirement: `knowledge/inspection/diagnostics-name-their-rule-set`
- Owner: `extension-content`
- Statement: When inspecting a Knowledge bundle, AXM shall name on every diagnostic exactly one rule set, reporting OKF conformance, with the failed rule, only for a failure of one of the three OKF 0.2 §11 conformance rules, the AgentXM profile for every other knowledge-quality check including guidance OKF leaves soft, and Registry safety for limits, containment, active content, and secrets.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, model
- Derived from: `agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md`, `packages/core/extension-content/src/knowledge/okf.test.ts`
- Assumptions: OKF 0.2 §11 is the complete base conformance contract; every other OKF constraint is soft guidance.; Rule 3 holds an index to §8 (no frontmatter beyond a bundle-root okf_version, entries grouped under headings) and a log to the one §9 MUST (ISO 8601 date headings); log frontmatter and newest-first ordering, which §9 does not require, are profile.
- Source: [`packages/core/extension-content/src/knowledge/diagnostics-name-their-rule-set.spec.ts`](../packages/core/extension-content/src/knowledge/diagnostics-name-their-rule-set.spec.ts)

##### Concept titles prefer the authored frontmatter title

- Requirement: `knowledge/inspection/titles-prefer-frontmatter`
- Owner: `extension-content`
- Statement: When inspecting a Knowledge document, AXM shall take its display title from a non-empty frontmatter title, else its first level-one heading outside code, else its concept ID, and shall report a missing title only when the document has neither a frontmatter title nor a level-one heading.
- Class: functional
- Role: interface
- Product goals: `knowledge-access`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Derived from: `agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md`, `apps/cli/help/topics/knowledge.md`
- Assumptions: OKF 0.2 §4.1 names frontmatter title as the display name and lets consumers derive one when it is omitted.
- Source: [`packages/core/extension-content/src/knowledge/titles-prefer-frontmatter.spec.ts`](../packages/core/extension-content/src/knowledge/titles-prefer-frontmatter.spec.ts)

### Goal: machine-automation

Machine consumers can drive AgentXM surfaces non-interactively with complete, schema-backed results separated from diagnostics.

#### Functional

##### ASCII display controls leave machine documents unchanged

- Requirement: `cli/ascii-controls-preserve-machine-output`
- Owner: `cli-e2e`
- Statement: When JSON output is selected, AXM shall leave result and diagnostic documents, apart from their per-invocation identity, unchanged by AXM_ASCII, TERM, LC_ALL, LC_CTYPE, and LANG display-symbol inputs.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI receives the actual environment inputs while producing a successful help-topic result and a Unicode-bearing help refusal on its real machine channels.
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/environment.md`
- Limitation: These examples compare one successful result and one expected failure; they do not claim every command, lifecycle-progress event, or runtime formatter is covered. Retires when: Add a distinct command or event example when source review identifies a display-symbol input reaching an uncovered machine producer.
- Source: [`apps/cli-e2e/src/ascii-controls-preserve-machine-output.spec.ts`](../apps/cli-e2e/src/ascii-controls-preserve-machine-output.spec.ts)

##### The environment can disable the startup update check

- Requirement: `cli/environment-disables-startup-update-check`
- Owner: `cli`
- Statement: When AXM_NO_UPDATE_CHECK is 1 or true, AXM shall omit the informational startup update notification and its release requests regardless of output or interaction mode, while allowing an explicitly invoked command to perform its required network operations.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The startup wrapper reads and writes the real update cache under an isolated native home while controlled HTTP and reporting ports observe requests and notifications.
- Methods: decision-table, example
- Open questions: Must agent sessions always skip startup checks when AXM_NO_UPDATE_CHECK is neither 1 nor true? Earlier environment help said they skip, but the current runtime and its internal test permit agent checks even without a TTY.; Does suppression also prohibit reading an existing update cache, beyond the absence of requests and notifications promised here?
- Limitation: The primary decision table uses a populated fresh cache and a controlled HTTP port; it establishes notification suppression and command-network independence, but does not by itself establish the absence of a background refresh when a cache is missing or stale. Retires when: Add a scheduler-coordinated missing/stale-cache control that observes the live startup wrapper's detached request and completion without wall-clock sleeps or leaked fibers.
- Source: [`apps/cli/src/environment-disables-startup-update-check.spec.ts`](../apps/cli/src/environment-disables-startup-update-check.spec.ts)

##### AXM on/off environment inputs use one vocabulary

- Requirement: `cli/environment/booleans-use-one-grammar`
- Owner: `cli`
- Statement: Every AXM on/off environment variable shall enable on exact 1 or true, disable on exact 0 or false, and use its documented default for any other value or absence. Standard environment inputs and multi-valued mode selectors retain their own vocabularies.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Derived from: `cli/ascii-human-output-preserves-content`, `cli/environment-disables-startup-update-check`
- Source: [`apps/cli/src/environment-booleans-use-one-grammar.spec.ts`](../apps/cli/src/environment-booleans-use-one-grammar.spec.ts)

##### The published exit-code reference matches the runtime exit codes

- Requirement: `cli/exit-codes-match-published-reference`
- Owner: `cli`
- Statement: The served exit-codes help topic shall list exactly the exit codes, their shared JSON error codes (blank for success and signals), and meanings the command line returns at runtime, with no missing, extra, or differing rows, machine-output help shall list all eleven blocking classes in schema order with their fixed exit or carried-cause mapping and identify human-required and external-blocked as live-wait classes, and an invocation the parser rejects, an apply stopped as approval required, or an operation terminated by a signal shall exit with the code whose published meaning names that outcome.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `knowledge-access`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: model, example
- Source: [`apps/cli/src/cli-runtime/exit-codes-match-published-reference.spec.ts`](../apps/cli/src/cli-runtime/exit-codes-match-published-reference.spec.ts)

##### Human help and machine references share parameter facts

- Requirement: `cli/help/parameters-share-metadata`
- Owner: `cli`
- Statement: Command help, machine help, and the CLI reference shall describe each parameter through one schema with its name, aliases, type, requiredness, description, value name, repeat bounds, choices, default, and numeric range when applicable. Choice sets of at most twelve shall render inline; larger choice sets shall reference their help while machine records retain every choice. Human facts shall follow choices or range, default, repeatable, and required, without marking optional arguments as required. Usage shall put flags before leaf positionals, and group usage shall name a subcommand. Every workspace scope flag shall share its description, choices, and default.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Source: [`apps/cli/src/root/help/parameters-share-metadata.spec.ts`](../apps/cli/src/root/help/parameters-share-metadata.spec.ts)

##### Schema topics expose the published JSON schema

- Requirement: `cli/help/schema-topics-return-json`
- Owner: `cli-e2e`
- Statement: When a schema help topic is requested, AXM shall return the published schema as parseable JSON, directly in ordinary output and as a structured schema object in a json-schema topic result in machine output.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: Actual CLI output is decoded and compared with the published schema artifacts, detecting Markdown wrapping or unrelated schema content.
- Methods: contract, decision-table
- Derived from: `apps/cli/help/README.md`, `apps/cli/src/root/help/command.test.ts`
- Source: [`apps/cli-e2e/src/help/schema-topics-return-json.spec.ts`](../apps/cli-e2e/src/help/schema-topics-return-json.spec.ts)

##### Machine topic help identifies text and structured JSON schemas

- Requirement: `cli/help/topics-identify-content-kind`
- Owner: `cli`
- Statement: AXM topic discovery shall identify each topic's content kind, and topic results shall carry Markdown as text or a JSON Schema as an object discriminated by that kind.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `knowledge-access`
- Boundary: memory; selection: per-change
- Methods: model, example
- Source: [`apps/cli/src/root/help/topics-identify-content-kind.spec.ts`](../apps/cli/src/root/help/topics-identify-content-kind.spec.ts)

##### Machine install output is one complete schema-backed plan document

- Requirement: `cli/install/machine-result-is-schema-backed`
- Owner: `cli`
- Statement: When the install command runs in machine output mode, it shall emit a single result document that satisfies the published plan-result schema and accounts for every unit exactly once in its counts, and preview shall report through that same contract with a previewed outcome.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: contract
- Additional evidence: process via [`apps/cli-e2e/src/cli-commands/skills/install/output-ux.e2e.test.ts`](../apps/cli-e2e/src/cli-commands/skills/install/output-ux.e2e.test.ts) — Observes the real process stdout document of the shipped CLI, which the in-memory renderer capture cannot prove.
- Source: [`apps/cli/src/root/install/machine-result-is-schema-backed.spec.ts`](../apps/cli/src/root/install/machine-result-is-schema-backed.spec.ts)

##### Every supported lint rule has a stable default and input scope

- Requirement: `cli/lint/catalog-is-complete`
- Owner: `workspace-features`
- Statement: The lint rule catalog shall expose exactly the accepted rule identities, and each rule shall declare its accepted default severity and the filesystem views (filesystem, git-index) it observes.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Boundary rationale: Rule identity, default severity, and input scope are properties of the composed catalog itself; reading them needs nothing but the catalog.
- Methods: contract, decision-table
- Derived from: `packages/core/workspace-features/src/linting/catalog/catalog-metadata.test.ts`, `packages/core/workspace-kernel/src/workspace-state/desired/settings/generated-schema.test.ts`
- Source: [`packages/core/workspace-features/src/linting/catalog/catalog-is-complete.spec.ts`](../packages/core/workspace-features/src/linting/catalog/catalog-is-complete.spec.ts)

##### The machine lint result names the official skill's compatibility reason and recovery

- Requirement: `cli/lint/compatibility-result-names-reason-and-recovery`
- Owner: `workspace-features`
- Statement: When lint runs in machine output mode, the result shall carry a compatibility result only when the workspace declares the official AXM skill and its desired and accepted state select a package to assess, and that result shall describe that selected package: its source and version, the reason it is incompatible, and the recovery action for its source authority with its next command, or no action when it is compatible. When settings or accepted state prevent selecting a package, the result shall carry no compatibility result, the workspace shall remain declared, and the canonical-state finding shall name the cause. A missing bundled AXM skill shall produce one compatibility finding without a duplicate authored-package error.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The compatibility block is a field of the feature's own machine document, decided from the workspace's declaration and canonical package; the envelope that carries it is the CLI's concern, not this rule's.
- Methods: decision-table
- Derived from: `cli/lint/official-skill-findings-follow-declared-intent`, `cli/lint/declared-official-skill-must-be-compatible`
- Supersedes: `cli/lint/official-skill-findings-follow-declared-intent`
- Open questions: The reason code reported for the authored and unreadable official-skill states is not pinned by the decision table, while every other error state pins one.
- Source: [`packages/core/workspace-features/src/linting/catalog/workspace/compatibility-result-names-reason-and-recovery.spec.ts`](../packages/core/workspace-features/src/linting/catalog/workspace/compatibility-result-names-reason-and-recovery.spec.ts)

##### Machine lint output carries facts and no advice

- Requirement: `cli/lint/machine-findings-carry-only-facts`
- Owner: `cli`
- Statement: When lint runs in machine output mode, each reported finding shall carry only fact fields, and the run shall emit no advisory or suggestion content on any channel.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Machine output mode and its channels are adapter concepts, so the lint adapter over a captured Output is the lowest layer that exercises both clauses; no process is needed to observe what it emitted.
- Methods: contract
- Derived from: `cli/lint/findings-name-the-violated-invariant`
- Source: [`apps/cli/src/root/lint/machine-findings-carry-only-facts.spec.ts`](../apps/cli/src/root/lint/machine-findings-carry-only-facts.spec.ts)

##### A plan-family operation publishes its lifecycle as typed events

- Requirement: `cli/long-running-operations-emit-lifecycle-events`
- Owner: `workspace-kernel`
- Statement: A plan-family operation shall publish an operation-started event, a phase-started event for each phase it enters, a unit-started and a unit-resolved event for every unit it attempts with its reviewed proposal on settlement, and exactly one settled event whose outcome equals the outcome of its result document; a unit it resolves as failed shall state on that event the category and detail its producer settled with, and a unit that settled as planned shall state none.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The lifecycle is published by the operation itself; the transport that encodes it for automation is owned separately by cli/machine-progress-events-follow-the-lifecycle-schema.
- Methods: contract, example
- Derived from: `cli/machine-progress-events-follow-the-lifecycle-schema`
- Limitation: The redaction example drives the shared credential-shape redaction the producer applies. Exact secret values harvested at a structured error boundary are redacted by the CLI envelope, which `cli/errors-do-not-disclose-credentials` owns. Retires when: Bind envelope evidence here if a producer is ever given the boundary's harvested secrets.
- Source: [`packages/core/workspace-kernel/src/planning/plan/long-running-operations-emit-lifecycle-events.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/long-running-operations-emit-lifecycle-events.spec.ts)

##### Machine error events use shared error codes and explicit interruption signals

- Requirement: `cli/machine-errors-use-declared-codes`
- Owner: `cli`
- Statement: Every stderr error event shall carry type error, a message, and a code from the shared ErrorCode vocabulary or interrupted, with signal present if and only if the code is interrupted, limited to SIGINT or SIGTERM, and without a reason field.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Derived from: `cli/machine-errors-use-the-stable-envelope`
- Additional evidence: process via [`apps/cli-e2e/src/signal-interruption.e2e.test.ts`](../apps/cli-e2e/src/signal-interruption.e2e.test.ts) — Delivers a real signal to the built binary mid-read, so the stderr termination event with its declared code and the signal exit code are observed from outside the process rather than derived in memory.
- Source: [`apps/cli/src/screen/machine-errors-use-declared-codes.spec.ts`](../apps/cli/src/screen/machine-errors-use-declared-codes.spec.ts)

##### A failed machine invocation still emits the stable error envelope

- Requirement: `cli/machine-errors-use-the-stable-envelope`
- Owner: `cli`
- Statement: When a machine-output invocation fails, it shall exit non-zero and write exactly one schema-valid error document to standard output that carries any structured problem the failure names and only an optional Diagnostic ID for retained support evidence, without an internal diagnostic object. A cause chain shall appear only with verbose or debug diagnostics, with stack entries limited to debug and message fields carrying explicit diagnostic messages rather than serialized arbitrary fields. Operation-failure envelopes shall preserve the same boundary, keeping every diagnostic line on standard error as a structured event; when it stops as approval required, it shall write exactly one schema-valid result document that names the block and its recovery.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: contract, decision-table
- Derived from: `cli/lockfile-version-errors-expose-structured-problem`
- Additional evidence: binary via [`apps/cli-e2e/src/binary-launcher.e2e.test.ts`](../apps/cli-e2e/src/binary-launcher.e2e.test.ts) — The compiled platform artifact runs through the built launcher in an isolated package layout. A controlled process independently observes argument, input and interruption behavior.
- Additional evidence: process via [`apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts`](../apps/cli-e2e/src/diagnostic-controls-select-the-requested-detail.e2e.test.ts) — Only a real process shows the selected detail reaching rendered stderr: the built CLI parses the global flags itself, reads the environment it was given, and renders cause and stack through the production error screen.
- Additional evidence: process via [`apps/cli-e2e/src/smoke.e2e.test.ts`](../apps/cli-e2e/src/smoke.e2e.test.ts) — Observes the shipped process streams under --json: exactly one stdout document per invocation, NDJSON diagnostics on stderr, and the redacted error envelope for failing and defect invocations — channel separation the in-memory renderer capture cannot prove.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts`](../apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts) — Proves the shipped command wiring emits exit 9 and one structured error document, refuses a newer axm.lock with upgrade guidance without changing project bytes, and preserves typed tool values through an install while rejecting an unrepresentable value without overwriting prior bytes.
- Source: [`apps/cli/src/cli-runtime/machine-errors-use-the-stable-envelope.spec.ts`](../apps/cli/src/cli-runtime/machine-errors-use-the-stable-envelope.spec.ts)

##### Machine output reports missing input or approval without prompting

- Requirement: `cli/machine-mode-never-prompts`
- Owner: `cli`
- Statement: When machine output mode is on, a command that cannot proceed without interactive input or approval shall stop without prompting, identify what it needs, and change no workspace state even from an interactive terminal, while with machine output off and an interactive prompt available the same request shall prompt and honor the answer.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: example
- Limitation: The skill-selection prompt has no in-memory interaction port, so the evidence that the same request prompts and honors the answer when machine output is off is carried by the setup command only. Retires when: An in-memory interaction port for the skill-selection prompt lets the harness record that prompt and its answer for install.
- Source: [`apps/cli/src/cli-runtime/machine-mode-never-prompts.spec.ts`](../apps/cli/src/cli-runtime/machine-mode-never-prompts.spec.ts)

##### Offline discovery publishes complete stdout schemas for every supported contract

- Requirement: `cli/machine-output/publishes-route-result-schemas`
- Owner: `cli`
- Statement: AXM shall publish offline command stdout contracts through axm schema with concise outlines, declared dotted and array-element field lookup preserving alternatives, standalone JSON Schema exports with only reachable local references, complete ordinary result and generic error and formatter alternatives, explicit credential or unavailable external-schema refusal, finite self-discovery, and the unfrozen diagnostic-record exception.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Additional evidence: process via [`apps/cli-e2e/src/schema-ignores-workspace-state.e2e.test.ts`](../apps/cli-e2e/src/schema-ignores-workspace-state.e2e.test.ts) — Real commands prove passive schema discovery against empty and malformed project/user state, reserved credential refusal, and that an exported whole-stdout contract validates the actual scalar Registry result.
- Additional evidence: process via [`apps/cli-e2e/src/wire-contract-evidence.e2e.test.ts`](../apps/cli-e2e/src/wire-contract-evidence.e2e.test.ts) — The shipped schema validates captured full stdout and rejects a changed envelope and undeclared field; supporting coverage assertions ensure formatter documents and errors cannot substitute for an observed domain result.
- Additional evidence: process via [`apps/cli-e2e/src/wire-remote-adapters.e2e.test.ts`](../apps/cli-e2e/src/wire-remote-adapters.e2e.test.ts) — A controlled HTTP Registry acknowledges actual token and lifecycle requests, while the built CLI emits independently asserted results that the shared harness validates against its discovered whole-stdout schemas.
- Source: [`apps/cli/src/machine-output-schemas.spec.ts`](../apps/cli/src/machine-output-schemas.spec.ts)

##### Machine progress events are the published lifecycle events, in order, before the result

- Requirement: `cli/machine-progress-events-follow-the-lifecycle-schema`
- Owner: `cli`
- Statement: When machine output mode is on and progress is enabled, every progress event written to standard error shall decode as one lifecycle event of the published schema whose sequence number strictly increases within its operation, the operation shall write exactly one settled event before its result document, read-only operations shall start in query mode and settle as completed, stderr shall use only the five published event types, served help shall list exactly the schema modes, phases, and settled outcomes in schema order, and a resolved unit that did not settle as planned shall carry the category and detail its producer settled with through that schema while a unit that settled as planned carries none.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: contract, example
- Derived from: `cli/machine-errors-use-the-stable-envelope`
- Source: [`apps/cli/src/screen/machine-progress-events-follow-the-lifecycle-schema.spec.ts`](../apps/cli/src/screen/machine-progress-events-follow-the-lifecycle-schema.spec.ts)

##### A stream that is not a terminal receives plain, unbounded human output

- Requirement: `cli/non-tty-output-is-plain-and-unpadded`
- Owner: `cli`
- Statement: When a standard stream receiving human output is not a terminal, AXM shall write no ANSI escape sequence to it and shall not wrap, truncate, or pad any line to a terminal width.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: example
- Open questions: When a stream is a capable terminal, should CI prohibit styling even when FORCE_COLOR explicitly requests it? Earlier environment help described unconditional plain CI output, while the resolver permits that terminal override; this requirement governs pipes and does not decide terminal precedence.
- Source: [`apps/cli/src/screen/non-tty-output-is-plain-and-unpadded.spec.ts`](../apps/cli/src/screen/non-tty-output-is-plain-and-unpadded.spec.ts)

##### Automation can compare a candidate with the work it settled

- Requirement: `cli/operation-proposals-survive-settlement`
- Owner: `cli`
- Statement: A plan result shall preserve each unit's reviewed proposal through settlement, count only affirmative proposals as changes in preview, and report only surviving commits as applied in both the machine result and completion telemetry.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `safe-repetition`
- Boundary: memory; selection: per-change
- Boundary rationale: The plan executor runs instrumented steps and the machine and telemetry adapters consume its actual result without a terminal or filesystem.
- Methods: contract
- Additional evidence: process via [`apps/cli-e2e/src/root-uninstall.e2e.test.ts`](../apps/cli-e2e/src/root-uninstall.e2e.test.ts) — Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.
- Source: [`apps/cli/src/operation-proposals-survive-settlement.spec.ts`](../apps/cli/src/operation-proposals-survive-settlement.spec.ts)

##### Output writes await delivery acknowledgement

- Requirement: `cli/output-writes-await-acknowledgement`
- Owner: `cli`
- Statement: The CLI shall await native output acknowledgement before reporting a write as delivered, preserve delivery failures as typed failures without exposing output content, and release per-write listeners on completion or interruption while preserving interruption.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`apps/cli/src/screen/output-writes-await-acknowledgement.spec.ts`](../apps/cli/src/screen/output-writes-await-acknowledgement.spec.ts)

##### Parameter roles state their supported grammar and effect

- Requirement: `cli/parameters/roles-match-supported-inputs`
- Owner: `cli`
- Statement: Agent subjects shall be positional, membership and inspection filters repeatable, and other single-agent roles separately named. Native import shall offer only configurable agents while rendering may offer hosted agents. Type filters for list, publish, and sync shall be repeatable, while view shall accept a single type to disambiguate a bare name. Sync type choices shall exclude packs. Owner flags shall use owner handles and reject all. Selection and advance-approval help shall name their distinct effects. Hook import and creation shall share the supported protocol choices, and hook configuration help shall state its JSON object and secret-reference grammar. Disable routes shall omit --ignore-release-age while enable routes retain it. Cache verification shall declare its application-state writes. Registry selection shall use a single --registry name-or-HTTP(S)-URL input. Native OAuth help shall state its exclusion of an Authorization header.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Derived from: `cli/agent-selection-is-membership-or-filter`, `cli/confirmation-flags-have-a-supported-purpose`
- Source: [`apps/cli/src/root/shared/parameter-roles-match-supported-inputs.spec.ts`](../apps/cli/src/root/shared/parameter-roles-match-supported-inputs.spec.ts)

##### Assessment uses its declared flag on every command

- Requirement: `cli/preview-uses-the-canonical-flag`
- Owner: `cli`
- Statement: Commands that assess their change without applying it shall accept --preview. Commands without a --preview assessment shall reject that flag, every command that offers preapproval shall accept --yes while every command without one shall reject it, and rendered help shall list --preview and --yes on exactly the commands whose capabilities declare them. Preview help shall use the shared description Show what would change without applying it.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: memory; selection: per-change
- Methods: contract
- Derived from: `cli/command-help-is-complete`
- Source: [`apps/cli/src/root/shared/preview-uses-the-canonical-flag.spec.ts`](../apps/cli/src/root/shared/preview-uses-the-canonical-flag.spec.ts)

##### Quiet machine output preserves results and diagnostics

- Requirement: `cli/quiet-preserves-machine-diagnostics`
- Owner: `cli`
- Statement: When quiet mode is used with machine output, AXM shall suppress progress events while preserving result documents and non-progress diagnostic events.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The production machine screen over recording output streams is where progress suppression and diagnostic preservation are decided; the built-CLI rows over real result and diagnostic streams are bound evidence at apps/cli-e2e/src/quiet-machine-output.e2e.test.ts.
- Methods: decision-table, example
- Derived from: `cli/machine-progress-events-follow-the-lifecycle-schema`, `apps/cli/help/topics/machine-output.md`, `apps/cli/src/screen/screen-machine.test.ts`, `apps/cli-e2e/src/quiet-machine-output.e2e.test.ts`
- Additional evidence: process via [`apps/cli-e2e/src/quiet-machine-output.e2e.test.ts`](../apps/cli-e2e/src/quiet-machine-output.e2e.test.ts) — Only a real invocation shows the quiet flag spellings reaching the machine screen and the result and diagnostic streams a caller actually reads.
- Source: [`apps/cli/src/screen/quiet-preserves-machine-diagnostics.spec.ts`](../apps/cli/src/screen/quiet-preserves-machine-diagnostics.spec.ts)

##### An explicit Registry selects transport and credential binding together

- Requirement: `cli/registry-input-selects-services`
- Owner: `cli-e2e`
- Statement: Published lifecycle, visibility, and view commands shall resolve --registry as a configured source name or absolute http(s) origin before composing Registry transport and credentials. An explicit selection shall override the settings default without sending requests to the unselected Registry, and shall present an ambient credential only when it names the settings-selected default Registry.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: Two real loopback servers distinguish selected and default origins under the built CLI; each server records the bearer header it receives.
- Methods: decision-table
- Derived from: `cli/settings-select-default-registry`, `cli/publication-uses-explicit-registry-target`, `cli/credentials-stay-with-their-registry`
- Limitation: The selected server refuses lookup with not_found. These examples establish target and credential composition before a possible write; transition effects are exercised by their owning specifications. Retires when: Retain composition checks alongside the owning acknowledged-transition evidence.
- Source: [`apps/cli-e2e/src/explicit-registry-selects-services.spec.ts`](../apps/cli-e2e/src/explicit-registry-selects-services.spec.ts)

##### Registry mutations report one acknowledged transition contract

- Requirement: `cli/registry-mutations-share-transition-contract`
- Owner: `cli`
- Statement: All eight published-extension Registry mutation commands shall emit registry-transition-v1 with their action, Registry origin, unversioned fqn, acknowledged before/after state, changed or already-current disposition, revision, message, and restorable false. An exact version shall appear separately as version. The CLI shall preserve acknowledged no-op outcomes and shall not emit superseded target, authority, or result fields.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production Registry mutation handlers share native temporary workspace settlement and recorded service ports; persisted state and transition outcomes are observed together.
- Methods: contract, decision-table
- Derived from: `apps/cli/src/machine-output-contracts.ts`
- Source: [`apps/cli/src/root/lifecycle/registry-mutations-share-transition-contract.spec.ts`](../apps/cli/src/root/lifecycle/registry-mutations-share-transition-contract.spec.ts)

##### Result, lifecycle and exit preserve one completion decision

- Requirement: `cli/results-share-one-completion`
- Owner: `cli`
- Statement: Every ordinary result shall expose its producer's operation mode and outcome independently of its command verdict, derive ok exactly from exit zero, preserve the same decision in lifecycle settlement, semantic telemetry, and process status, and emit one minified JSON document with a trailing newline without changing authored strings. Failures before operation start shall retain their classified process exit without inventing an operation completion.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Derived from: `cli/machine-progress-events-follow-the-lifecycle-schema`
- Assumptions: Producer-specific specifications own the decision; this boundary observes the real machine writer and operation transport, not an operating-system pipe.
- Source: [`apps/cli/src/cli-runtime/results-share-one-completion.spec.ts`](../apps/cli/src/cli-runtime/results-share-one-completion.spec.ts)

##### A retried unit reports which attempt is in flight, to machines and to people alike

- Requirement: `cli/retried-work-names-the-attempt-in-flight`
- Owner: `cli`
- Statement: When a producer retries a unit's work, the unit's progress events shall carry the attempt in flight and the attempt limit, a machine progress event shall carry both unchanged through the published lifecycle schema, and human output shall announce each later attempt once, omit stale measurements and the initial zero marker, and show only amounts observed on the current attempt without calling the first attempt a retry.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: The attempt is stated by the producer on the published event; which work retries, and how often, belongs to each producer's request policy and is not decided here.
- Methods: contract, example
- Derived from: `cli/machine-progress-events-follow-the-lifecycle-schema`, `packages/supporting/registry-client/src/request-policy.test.ts`, `packages/supporting/registry-client/src/remote-client.test.ts`, `packages/core/workspace-kernel/src/operations/operation-events.test.ts`
- Limitation: Examples drive the published schema, the projector, and the active presentation over an authored event log. A registry download that a transport failure actually retries is witnessed by ordinary tests in the registry client, not decided here. Retires when: Bind producer evidence here when a retrying producer's own attempt reporting is allocated its own obligation.
- Source: [`apps/cli/src/screen/retried-work-names-the-attempt-in-flight.spec.ts`](../apps/cli/src/screen/retried-work-names-the-attempt-in-flight.spec.ts)

##### Settings select one default Registry

- Requirement: `cli/settings-select-default-registry`
- Owner: `cli`
- Statement: AXM shall select one effective default Registry from project settings, then user settings, then the built-in AgentXM source, and an explicit Registry only by a configured source name or an http(s) origin; shall treat a malformed settings document, an invalid, reserved, or duplicate source name, an unknown selected source, or a Registry location that is not an http(s) origin or a file URL as a typed failure naming the settings that caused it, never selecting another Registry; and shall read and validate that selection only when a command first needs a Registry.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `extension-adoption`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The composition root reads real project and user settings through the production document loaders; built-CLI authentication, non-Registry commands, and publish rows are bound evidence for the process boundary.
- Methods: example, decision-table
- Derived from: `apps/cli/help/topics/settings.md`, `apps/cli/src/runtime.ts`, `packages/core/workspace-kernel/src/workspace-state/workspace/registry-selection.ts`, `extension-identity/registry-endpoints-have-one-meaning`
- Supersedes: `cli/environment-selects-built-in-extension-source`, `cli/environment-selects-registry-services`
- Additional evidence: process via [`apps/cli-e2e/src/registry-service-origin.e2e.test.ts`](../apps/cli-e2e/src/registry-service-origin.e2e.test.ts) — Only a real invocation against a controlled HTTP origin shows the settings-selected default Registry reaching the wire, an invalid selection being refused before any credential is read or request leaves the process, and a file Registry refusing lifecycle and authentication commands.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-registry-observations.e2e.test.ts) — The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.
- Source: [`apps/cli/src/settings-select-default-registry.spec.ts`](../apps/cli/src/settings-select-default-registry.spec.ts)

##### Share selects one ecosystem and uses the global execution directory

- Requirement: `cli/share/selection-is-explicit`
- Owner: `cli`
- Statement: Share and discover shall take no directory positional, and share shall expose one optional, nonrepeatable --ecosystem choice over supported package metadata ecosystems. Both routes shall use the execution directory selected by global -C.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Derived from: `cli/commands-use-selected-directory`
- Source: [`apps/cli/src/root/share/selection-is-explicit.spec.ts`](../apps/cli/src/root/share/selection-is-explicit.spec.ts)

##### Startup controls agree with Effect CLI before dispatch

- Requirement: `cli/startup-controls-conform-to-parser`
- Owner: `cli`
- Statement: AXM shall use the registered CLI grammar for JSON output, diagnostic precedence, credential stdout protection and offline posture, including clustered aliases, explicit Boolean values, negation and the option terminator, reserve credential stdout even on failure, and leave invalid or repeated arguments to the parser.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Additional evidence: binary via [`apps/cli-e2e/src/binary-smoke.e2e.test.ts`](../apps/cli-e2e/src/binary-smoke.e2e.test.ts) — Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.
- Source: [`apps/cli/src/cli-flags/startup-controls-conform-to-parser.spec.ts`](../apps/cli/src/cli-flags/startup-controls-conform-to-parser.spec.ts)

##### Token output exposes the effective credential on request

- Requirement: `cli/token/returns-effective-token`
- Owner: `cli`
- Statement: When a credential is available and raw token output is requested or stdout is an interactive terminal, axm token show shall write that credential alone, followed by one newline, to stdout and nothing else there.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/auth/token.ts`
- Additional evidence: process via [`apps/cli-e2e/src/auth.e2e.test.ts`](../apps/cli-e2e/src/auth.e2e.test.ts) — This Vitest entrypoint executes the imported cli-commands/auth/token/token.e2e.ts scenarios through real CLI processes. They observe raw/JSON token stdout. Imported source bytes remain part of the repository execution inputs; this binding attributes evidence to the selected entrypoint, not to an import alone.
- Source: [`apps/cli/src/root/auth/token-returns-effective-token.spec.ts`](../apps/cli/src/root/auth/token-returns-effective-token.spec.ts)

##### Typed updates distinguish exact sources from repeated local-name filters

- Requirement: `cli/update/typed-selectors-are-unambiguous`
- Owner: `cli`
- Statement: Every typed update command shall expose --source for an exact source-only selector, positional names for installed names or globs, and --reinstall for reacquisition. Root update shall expose --reinstall; no install route shall expose --reinstall.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table
- Source: [`apps/cli/src/root/update/typed-selectors-are-unambiguous.spec.ts`](../apps/cli/src/root/update/typed-selectors-are-unambiguous.spec.ts)

##### Machine upgrade emits one complete assessment

- Requirement: `cli/upgrade/machine-result-is-upgrade-assessment`
- Owner: `cli`
- Statement: When upgrade reports an assessment in machine mode, AXM shall emit exactly one upgrade-assessment-v1 result that separately records intent, platform, ownership, canonical selection, installer availability, target, mutation, verification, recovery, command evidence, and disposition, with its operation mode and outcome in the common envelope and ok agreeing with process exit. The command offered to apply a preview shall pin the resolved target version and retain the reinstall choice.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Source: [`apps/cli/src/root/upgrade/machine-result-is-upgrade-assessment.spec.ts`](../apps/cli/src/root/upgrade/machine-result-is-upgrade-assessment.spec.ts)

##### Version output identifies the running release

- Requirement: `cli/version-output-identifies-running-release`
- Owner: `cli-e2e`
- Statement: When the version flag is requested, AXM shall report the running CLI release version, using a structured version document when machine output is selected.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: process; selection: per-change
- Boundary rationale: The built CLI process must report its package release identity through the actual global formatter in both human and machine modes.
- Methods: contract, example
- Derived from: `apps/cli/help/topics/machine-output.md`, `apps/cli-e2e/src/smoke.e2e.test.ts`, `apps/cli-e2e/src/binary-smoke.e2e.test.ts`
- Limitation: These examples exercise the built JavaScript entrypoint through Bun. Compiled and externally installed release identities require evidence for those exact artifacts. Retires when: Bind exact version readback to identified compiled and installed release artifacts.
- Source: [`apps/cli-e2e/src/version-output-identifies-running-release.spec.ts`](../apps/cli-e2e/src/version-output-identifies-running-release.spec.ts)

##### Machine version output identifies the manifest and before and after versions

- Requirement: `cli/version/machine-result-identifies-manifest-change`
- Owner: `cli`
- Statement: When a version change runs in machine mode, AXM shall emit one plan-result document identifying the selected extension, manifest path, previous and resulting versions, and whether a change was applied or unnecessary.
- Class: functional
- Role: interface
- Product goals: `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: The in-process CLI handler composes production workspace services over native temporary project and user directories; recorded output is observed alongside persisted state.
- Methods: example, decision-table
- Derived from: `apps/cli/src/root/version/command.ts`, `packages/core/workspace-features/src/authoring/version/change-authored-version.ts`
- Open questions: Whether the version machine result stays a plan-result document once the authoring use case returns a version-specific typed outcome is undecided; if it is replaced, the units and counts assertions here must be re-accepted.
- Source: [`apps/cli/src/root/version/machine-result-identifies-manifest-change.spec.ts`](../apps/cli/src/root/version/machine-result-identifies-manifest-change.spec.ts)

##### The published lockfile schema describes representable accepted-input constraints

- Requirement: `settings-contract/published-lockfile-schema-agrees-with-accepted-input`
- Owner: `cli`
- Statement: The published lockfile JSON Schema shall agree with the CLI on supported version, required and forbidden fields, source-family structures, canonical identifier and digest patterns, binding names, and representable path constraints. Its descriptions shall distinguish CLI-only graph, domain-parser, and TOML-type validation; schema success alone shall not assert a valid accepted-resolution graph.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: contract, example, decision-table
- Derived from: `settings-contract/published-schemas-agree-with-accepted-input`
- Supersedes: `settings-contract/published-schemas-agree-with-accepted-input`
- Assumptions: The schema documents shipped as package site content are the same documents published at the public schema URLs that editors and automation fetch.
- Source: [`apps/cli/src/published-schemas/published-lockfile-schema-agrees-with-accepted-input.spec.ts`](../apps/cli/src/published-schemas/published-lockfile-schema-agrees-with-accepted-input.spec.ts)

##### The published settings schema describes what the product accepts

- Requirement: `settings-contract/published-settings-schema-agrees-with-accepted-input`
- Owner: `cli`
- Statement: The published settings schema shall agree with the product on every example document, lint rule identity, and severity value it admits, shall not admit an unregistered rule, wildcard rule, or misspelled severity, and shall declare agent selection on the workspace settings document alone, admitting no per-entry agent subset.
- Class: functional
- Role: interface
- Product goals: `machine-automation`, `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Derived from: `settings-contract/published-schemas-agree-with-accepted-input`
- Supersedes: `settings-contract/published-schemas-agree-with-accepted-input`
- Assumptions: The schema documents shipped as package site content are the same documents published at the public schema URLs that editors and automation fetch.
- Source: [`apps/cli/src/published-schemas/published-settings-schema-agrees-with-accepted-input.spec.ts`](../apps/cli/src/published-schemas/published-settings-schema-agrees-with-accepted-input.spec.ts)

#### Constraints

##### Credential export needs an explicit, secret-safe output mode

- Requirement: `cli/token/credential-output-requires-explicit-mode`
- Owner: `cli`
- Statement: When axm token show is asked for JSON output, or without --plain while stdout is not an interactive terminal, AXM shall report a usage failure before resolving or refreshing any credential, and shall write no credential.
- Class: constraint (security)
- Role: interface
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `apps/cli/src/root/auth/token.ts`
- Source: [`apps/cli/src/root/auth/credential-output-requires-explicit-mode.spec.ts`](../apps/cli/src/root/auth/credential-output-requires-explicit-mode.spec.ts)

### Goal: platform-reach

AXM works on every supported operating system, runtime, shell, and filesystem.

#### Functional

##### Public installers pin the latest complete release

- Requirement: `system/installability/native-installers-pin-latest-release`
- Owner: `cli-e2e`
- Statement: When AXM_INSTALL_VERSION is unset, public installers shall resolve the production distribution's latest stable version once and install its immutable checksum-verified executable without querying GitHub.
- Class: functional
- Role: interface
- Product goals: `platform-reach`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: Runs the actual shell installer with a controlled downloader and independently reads the committed executable.
- Methods: example
- Limitation: These controlled URL-selection cases run on macOS/Linux; PowerShell and cmd retain their existing Windows installed-product coverage without controlled latest-pointer selection. Retires when: Run the same pointer-and-version control through the Windows installers.
- Source: [`apps/cli-e2e/src/installers/native-installers-pin-latest-release.spec.ts`](../apps/cli-e2e/src/installers/native-installers-pin-latest-release.spec.ts)

##### Public installers install the requested release version

- Requirement: `system/installability/native-installers-use-requested-version`
- Owner: `cli-e2e`
- Statement: When AXM_INSTALL_VERSION names an exact unprefixed major.minor.patch release without prerelease or build metadata, the public installers shall select that immutable release without latest-release discovery and shall install only an executable reporting that version.
- Class: functional
- Role: interface
- Product goals: `platform-reach`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The actual public shell installer runs with a controlled downloader; exact and mutable release URLs return different checksum-valid executable bytes, and independent filesystem readback establishes which release was committed.
- Methods: example
- Derived from: `apps/cli/help/topics/environment.md`, `apps/cli/help/topics/upgrade.md`, `apps/cli/site-content/install.sh`, `apps/cli/site-content/install.ps1`
- Assumptions: When AXM_INSTALL_VERSION is unset, public installers select the latest complete release from the production distribution.
- Open questions: What observable refusal and recovery must an invalid AXM_INSTALL_VERSION produce? The public source declares the supported value domain but does not state pre-request rejection, exact diagnostics, or preservation timing.; Are prerelease and build-metadata versions supported by the public installers? The stated unprefixed-semver domain is broader than the accepted exact-upgrade stable-version domain; do not import upgrade's restriction without a decision.
- Limitation: The direct cases run the shell installer on macOS/Linux. Existing PowerShell/cmd installed-product evidence verifies installation but does not discriminate immutable-version routing from latest routing; that missing URL-and-version control remains explicit. Retires when: Add the same selected-versus-newer transport control to the actual PowerShell installer and its cmd entrypoint on the supported Windows matrix.
- Source: [`apps/cli-e2e/src/installers/native-installers-use-requested-version.spec.ts`](../apps/cli-e2e/src/installers/native-installers-use-requested-version.spec.ts)

##### Native installers use the selected destination directory

- Requirement: `system/installability/native-installers-use-selected-directory`
- Owner: `cli-e2e`
- Statement: When AXM_INSTALL_DIR selects an absolute directory, AXM's bash, PowerShell, and cmd installers shall install the executable in that directory.
- Class: functional
- Role: interface
- Product goals: `platform-reach`
- Boundary: process; selection: per-change
- Boundary rationale: The primary example executes the actual shell installer against a local download fixture and observes the installed bytes; the existing installed-product suite binds real AXM execution for every supported installer shell.
- Methods: example
- Derived from: `apps/cli/help/topics/environment.md`, `apps/cli-e2e/src/install-verification.e2e.test.ts`
- Limitation: The primary macOS/Linux example installs a version-answering fixture and does not establish AXM startup or Windows installer behavior. Those observations remain in the bound real-binary installed suite and its Windows shell matrix. Retires when: Retain successful real AXM installation evidence for the selected directory on every supported installer shell and platform.
- Additional evidence: installed via [`apps/cli-e2e/src/install-verification.e2e.test.ts`](../apps/cli-e2e/src/install-verification.e2e.test.ts) — Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.
- Source: [`apps/cli-e2e/src/installers/native-installers-use-selected-directory.spec.ts`](../apps/cli-e2e/src/installers/native-installers-use-selected-directory.spec.ts)

### Goal: privacy-and-consent

Observation of product use stays within the documented data boundary and under the control of the person being observed.

#### Functional

##### Diagnostic export names its source and destination as positionals

- Requirement: `cli/diagnostics/export-names-its-destination`
- Owner: `cli`
- Statement: Diagnostic export shall require the diagnostic ID and destination as positionals, followed by no further positional inputs, and require --review-sha256 for the reviewed record. Help shall identify the destination as a new local file that is never uploaded and identify the review hash as required.
- Class: functional
- Role: interface
- Product goals: `privacy-and-consent`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: contract
- Derived from: `system/reliability/failure-diagnostics-can-be-reviewed-and-exported`
- Source: [`apps/cli/src/root/diagnostics/export-names-its-destination.spec.ts`](../apps/cli/src/root/diagnostics/export-names-its-destination.spec.ts)

#### Quality

##### Local tracing requires explicit activation and excludes private inputs

- Requirement: `cli/local-tracing-stays-local-and-private`
- Owner: `cli`
- Statement: Diagnostic tracing shall create an exporter only after explicit process-level activation, send only to a local endpoint independently of product telemetry, and exclude secrets, content, raw arguments, sensitive paths, and automatic error details from exported data.
- Class: quality (security)
- Role: interface
- Product goals: `privacy-and-consent`
- Boundary: platform; selection: per-change
- Boundary rationale: The actual exporter is observed at a real loopback HTTP receiver, including rejected and redirected endpoints.
- Methods: example
- Additional evidence: binary via [`apps/cli-e2e/src/binary-local-tracing.e2e.test.ts`](../apps/cli-e2e/src/binary-local-tracing.e2e.test.ts) — Runs the compiled CLI with a real local collector, checks disabled and enabled export, verifies stdout/stderr/exit equivalence, and proves ambient proxy settings do not redirect diagnostic traffic.
- Source: [`apps/cli/src/cli-runtime/local-tracing-stays-local-and-private.spec.ts`](../apps/cli/src/cli-runtime/local-tracing-stays-local-and-private.spec.ts)

##### Skill install telemetry identifies only currently public sources

- Requirement: `system/security/skill-install-telemetry-public-identity`
- Owner: `cli`
- Statement: Skill installation telemetry shall report stable public source coordinates separately from immutable revision, with finite caller and verified target agents; Registry evidence must be current and production-owned, GitHub evidence must be an unauthenticated fixed-origin public response memoized only within the invocation, and absent consent or evidence shall omit the observation without changing installation outcomes or starting preview visibility probes.
- Class: quality (privacy)
- Role: interface
- Product goals: `privacy-and-consent`
- Boundary: memory; selection: per-change
- Methods: contract, decision-table, example
- Derived from: `system/security/telemetry-consent-and-precedence`
- Source: [`apps/cli/src/telemetry/skill-install-telemetry.spec.ts`](../apps/cli/src/telemetry/skill-install-telemetry.spec.ts)

##### Telemetry excludes extension content and secrets

- Requirement: `system/security/telemetry-payloads-respect-data-boundary`
- Owner: `cli`
- Statement: Every telemetry event and error report AXM sends shall conform to AgentXM Telemetry Ingest API 0.5.0 and contain only identity, correlation, timing, client, command-observation, eligible public skill coordinates and revisions, finite caller and target agent identities, and allowlisted failure-identity data, excluding extension content, authored instructions and knowledge, credentials, and resolved secret values.
- Class: quality (privacy)
- Role: interface
- Product goals: `privacy-and-consent`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Source: [`apps/cli/src/telemetry/telemetry-payloads-respect-data-boundary.spec.ts`](../apps/cli/src/telemetry/telemetry-payloads-respect-data-boundary.spec.ts)

##### Enabled telemetry uses random installation identity

- Requirement: `system/security/telemetry-uses-anonymous-installation-identity`
- Owner: `cli`
- Statement: When telemetry is enabled, AXM shall use a persisted random installation identity rather than a machine-derived identity, mark usage events anonymous, assign each usage event and error report a fresh retry-stable event identity, create no telemetry identity while collection is disabled, and, when identity storage is unavailable, send an eligible error report without an installation identity, skip usage events that require one, and never substitute a shared fallback identity.
- Class: quality (privacy)
- Role: interface
- Product goals: `privacy-and-consent`
- Boundary: platform; selection: per-change
- Boundary rationale: Separate reporter invocations persist and reuse installation identity in a native temporary home; a controlled HTTP port records the resulting anonymous events.
- Methods: example
- Source: [`apps/cli/src/telemetry/telemetry-uses-anonymous-installation-identity.spec.ts`](../apps/cli/src/telemetry/telemetry-uses-anonymous-installation-identity.spec.ts)

### Goal: safe-repetition

Every operation is safe to repeat and safe to interrupt: reruns are no-ops, failures roll back their closure, and surviving authority converges.

#### Functional

##### Unreadable cache configuration prevents cache and registry work

- Requirement: `cli/cache/configuration-failure-prevents-work`
- Owner: `registry-client`
- Statement: When a source for AXM's user cache placement cannot be read, cache operations and remote Registry client creation shall return the configuration failure without substituting a default cache path, modifying cached files, or sending Registry requests.
- Class: functional
- Role: interface
- Product goals: `safe-repetition`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Source: [`packages/supporting/registry-client/src/cache-configuration-failure-prevents-work.spec.ts`](../packages/supporting/registry-client/src/cache-configuration-failure-prevents-work.spec.ts)

### Goal: trustworthy-distribution

Publishing and acquiring extensions preserves integrity, provenance, and immutable accepted resolutions.

#### Functional

##### Changelog entries are the shallowest headings that lead with a version

- Requirement: `changelog/entries/headings-lead-with-a-version`
- Owner: `extension-content`
- Statement: When reading a package's root CHANGELOG.md, AXM shall treat as entries exactly the headings outside code, at the shallowest level where any heading leads with a semantic version, whose text is that version, optionally in brackets that may carry an inline link, followed by nothing, an em dash and a date, a parenthesised date, or a hyphen and a date, and shall keep each version exactly as written.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Derived from: `apps/cli/help/topics/authoring.md`, `apps/cli/help/topics/publish.md`
- Assumptions: Keep a Changelog headings such as `## [1.2.0] - 2025-01-02`, release-tool headings such as `## [1.2.0](https://example.com/compare/v1.1.0...v1.2.0) (2025-01-02)`, and plain `## 1.2.0` headings are the forms publishers write.
- Source: [`packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.spec.ts`](../packages/core/extension-content/src/changelog/entry-headings-lead-with-a-version.spec.ts)

##### The publication archive matches its complete reported inventory

- Requirement: `cli/publish/archive-inventory-matches-published-bytes`
- Owner: `workspace-features`
- Statement: Publish shall include every regular package-root file, executable mode, empty directory, and contained relative link (including cycles) as selected by the resolved Git-ignore or explicit include/exclude policy, with publication controls omitted and the distribution manifest sanitized, and report the complete included and excluded paths, byte sizes, matched inherited and all explicit patterns with origins and match counts, the count of unmatched inherited patterns omitted only from the explanation, warnings, total uncompressed archive and ZIP bytes, and SRI SHA-512 integrity that describe the archive it publishes without changing selection or policy identity.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production publishing reads authored packages from a native temporary workspace and prepares actual archive bytes; controlled Registry ports isolate remote behavior.
- Methods: example, contract
- Derived from: `apps/cli/help/topics/publish.md`, `apps/cli/src/root/publish/command.test.ts`
- Source: [`packages/core/workspace-features/src/publishing/archive/archive-inventory-matches-published-bytes.spec.ts`](../packages/core/workspace-features/src/publishing/archive/archive-inventory-matches-published-bytes.spec.ts)

##### Publication reports the Registry's lifecycle refusal

- Requirement: `cli/publish/reports-lifecycle-refusal-reason`
- Owner: `workspace-features`
- Statement: When the Registry refuses an admitted publication because the extension is deleting, held, or archived, AXM shall report that exact lifecycle reason for the failed candidate rather than classify the refusal as an integrity conflict.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, contract
- Derived from: `packages/core/workspace-features/src/publishing/publish/use-case.ts`
- Source: [`packages/core/workspace-features/src/publishing/upload/reports-lifecycle-refusal-reason.spec.ts`](../packages/core/workspace-features/src/publishing/upload/reports-lifecycle-refusal-reason.spec.ts)

##### Release verification reads the Registry without changing any state

- Requirement: `cli/verify/is-read-only`
- Owner: `cli-e2e`
- Statement: Verify shall send only Registry selection, content admission and archive download requests, and shall not upload, preview or settle a publication, change Registry lifecycle state, or write workspace content, settings, lockfile or native agent state.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: process; selection: per-change
- Boundary rationale: Separate CLI processes verify releases from a native workspace while an independent HTTP Registry journals every request and keeps its stored versions, and protected-state snapshots detect workspace, settings and credential writes.
- Methods: example
- Derived from: `docs/architecture/commands/overview.md`
- Assumptions: Startup update checks and telemetry are disabled in this isolated fixture; their separately owned delivery does not read the Registry on behalf of verify.; The local archive cache may receive a verified copy; it is reusable acquisition state, not workspace, settings or Registry state.
- Source: [`apps/cli-e2e/src/verify-is-read-only.spec.ts`](../apps/cli-e2e/src/verify-is-read-only.spec.ts)

##### Verify selects only exact releases or one publish result

- Requirement: `cli/verify/selection-is-exact-and-explicit`
- Owner: `cli`
- Statement: Verify shall select releases only from exact versioned references or from one publish result, accept an expected integrity only with a single exact reference, show contextual usage when nothing is selected, and refuse a range, tag, bare name, unknown type or mixed selection as a usage error before any Registry request.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Additional evidence: process via [`apps/cli-e2e/src/verify-published-releases.e2e.test.ts`](../apps/cli-e2e/src/verify-published-releases.e2e.test.ts) — The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.
- Source: [`apps/cli/src/root/verify/selection-is-exact-and-explicit.spec.ts`](../apps/cli/src/root/verify/selection-is-exact-and-explicit.spec.ts)

##### Publication policy distinguishes inherited, empty, and explicit selection

- Requirement: `extension-contracts/publication-policy-has-explicit-selection-fields`
- Owner: `extension-model`
- Statement: Extension manifests shall accept ordered include and exclude arrays of single-line Git-style patterns, preserve their order and omitted or empty presence, and reject unrecognized publication fields including the superseded ignore field.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Source: [`packages/core/extension-model/src/unstable/extensions/publication-policy-has-explicit-selection-fields.spec.ts`](../packages/core/extension-model/src/unstable/extensions/publication-policy-has-explicit-selection-fields.spec.ts)

##### A workspace source offers what its authored roots hold

- Requirement: `extension-discovery/workspace-sources-offer-their-authored-roots`
- Owner: `workspace-kernel`
- Statement: When a source root carries AXM workspace settings and is not itself a package, discovery shall offer exactly the packages directly inside the root's authored type directories, each the configured directory or else the default, shall not offer a package anywhere else beneath that root, and shall refuse the source when its settings place an authored directory where a workspace cannot keep one; for any source root that is not itself a package, discovery shall report the packages beneath the root's install root as held rather than offered, at whatever depth they sit, and shall keep a package the source also authors as the source's own; a directory named as the source root shall be classified by its own contents, and a root without workspace settings shall keep ordinary repository discovery.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Production source discovery reads authored packages from native temporary workspace roots and observes their selected paths.
- Methods: example, decision-table
- Derived from: `extension-discovery/all-manifest-kinds-from-git-and-path`
- Assumptions: A source root carries workspace settings when `axm.json` sits directly in it, and keeps the packages it acquired beneath `agent_extensions/` directly in it.
- Open questions: Should a workspace source offer a package that sits in an authored root but that its settings do not declare, as it does today, or only its declared entries?; Should a workspace beneath the source root, with settings of its own, contribute what it authors to the enclosing source's offer?
- Source: [`packages/core/workspace-kernel/src/sources/workspace-sources-offer-their-authored-roots.spec.ts`](../packages/core/workspace-kernel/src/sources/workspace-sources-offer-their-authored-roots.spec.ts)

##### A Registry location names one Registry however it is spelled

- Requirement: `extension-identity/registry-endpoints-have-one-meaning`
- Owner: `extension-model`
- Statement: A Registry location shall be accepted only as an http(s) origin or a file URL without credentials, query, or fragment, and two accepted locations shall name the same Registry exactly when their scheme, normalized host, and effective port (or canonical file directory) agree, while any other location shall be rejected without echoing its secret-bearing parts.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: property, example
- Derived from: `cli/settings-select-default-registry`, `cli/credentials-stay-with-their-registry`
- Source: [`packages/core/extension-model/src/unstable/extensions/registry-endpoints-have-one-meaning.spec.ts`](../packages/core/extension-model/src/unstable/extensions/registry-endpoints-have-one-meaning.spec.ts)

##### Distributed Hook extensions preserve all runtime resources

- Requirement: `extensions/hooks/distribution-preserves-runtime-resources`
- Owner: `extension-content`
- Statement: Filtering a Hook archive shall preserve every declared implementation entrypoint and shared asset, including unselected variants. Author-only fixture inputs and expectations may be omitted without preventing installation or native activation.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `agent-interoperability`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/extension-content/src/packaging/filtered-package-validation.spec.ts`](../packages/core/extension-content/src/packaging/filtered-package-validation.spec.ts)

##### Logical exact-content admission retains independent outcomes across bounded exchanges

- Requirement: `registry-client/batches-exact-content-admission`
- Owner: `registry-client`
- Statement: AXM shall split a logical exact-content admission into requests of at most 100 items and 256 KiB, correlate outcomes by caller key, and retain each item's result independently across request boundaries while refusing all items in a malformed response batch.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Boundary rationale: The production client emits encoded HTTP requests to a recording transport. This proves wire shape and result mapping, not deployed server policy or real sockets.
- Methods: contract, example
- Derived from: `packages/supporting/registry-client/specs/registry-openapi.json`
- Additional evidence: process via [`apps/cli-e2e/src/warm-restore-admission.e2e.test.ts`](../apps/cli-e2e/src/warm-restore-admission.e2e.test.ts) — A compiled CLI restores ten exact identities from its real warm archive cache. The independent HTTP Registry journal records batch membership and every wire request; the controlled server does not establish deployed policy behavior.
- Source: [`packages/supporting/registry-client/src/batches-exact-content-admission.spec.ts`](../packages/supporting/registry-client/src/batches-exact-content-admission.spec.ts)

##### Cached archives retain current Registry content authorization

- Requirement: `registry-client/cached-archives-require-current-authorization`
- Owner: `registry-client`
- Statement: When reusing a Registry archive from its cache, AXM shall validate current archive download authorization and matching integrity before returning the bytes, retaining exact-version publisher binding evidence and applying the same checks to verification-purpose acquisitions.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: A real temporary archive cache and controlled Registry responses expose whether a later acquisition returns bytes after access is withdrawn.
- Methods: contract, decision-table
- Derived from: `packages/supporting/registry-client/specs/registry-openapi.json`
- Additional evidence: process via [`apps/cli-e2e/src/published-hook-access.e2e.test.ts`](../apps/cli-e2e/src/published-hook-access.e2e.test.ts) — The compiled CLI warms a remote Hook archive cache, then refuses its content after current access is revoked while public metadata stays available; the independent HTTP journal observes verification-purpose traffic.
- Source: [`packages/supporting/registry-client/src/cached-archives-require-current-authorization.spec.ts`](../packages/supporting/registry-client/src/cached-archives-require-current-authorization.spec.ts)

##### Content admission owns one callback and all byte access within it

- Requirement: `registry-client/content-access-is-callback-scoped`
- Owner: `registry-client`
- Statement: AXM shall admit the complete exact-content set under a stable credential context before invoking its content callback, allow byte reads only for admitted identities while that callback and credential context remain active, and require fresh admission after credential refresh or for each subsequent callback without a per-archive authorization round inside the cache.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: A real filesystem cache is read through the production HTTP Registry adapter over a recording transport. The evidence covers local byte reuse and callback lifetime, not deployed policy or workspace settlement.
- Methods: contract, example
- Additional evidence: process via [`apps/cli-e2e/src/warm-restore-admission.e2e.test.ts`](../apps/cli-e2e/src/warm-restore-admission.e2e.test.ts) — A compiled CLI restores ten exact identities from its real warm archive cache. The independent HTTP Registry journal records batch membership and every wire request; the controlled server does not establish deployed policy behavior.
- Source: [`packages/supporting/registry-client/src/content-access-is-callback-scoped.spec.ts`](../packages/supporting/registry-client/src/content-access-is-callback-scoped.spec.ts)

##### Large workspace discovery respects the Registry request contract

- Requirement: `registry-client/discovery-respects-request-limits`
- Owner: `registry-client`
- Statement: AXM shall divide package discovery into requests within the Registry's package, declared-extension, and encoded JSON byte limits, preserve each package's complete normalized declarations and version ranges, refuse a package that cannot fit alone before sending any request, and return all results in input order only when every request succeeds.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Recorded HTTP bytes and responses expose all request bounds, package integrity, ordering, and partial-failure handling through the public client factory.
- Methods: contract, example
- Derived from: `packages/supporting/registry-client/specs/registry-openapi.json`
- Source: [`packages/supporting/registry-client/src/discovery-respects-request-limits.spec.ts`](../packages/supporting/registry-client/src/discovery-respects-request-limits.spec.ts)

##### Unconditional archive acquisition requires a complete response

- Requirement: `registry-client/remote-archives-require-complete-responses`
- Owner: `registry-client`
- Statement: For an unconditional Registry archive GET, AXM shall accept only a complete 200 response, refuse partial or bodyless success responses before admitting archive bytes, and preserve response evidence without retrying a permanent refusal.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Controlled HTTP responses expose admission, attempts, and failure metadata through the public client factory.
- Methods: contract, decision-table
- Derived from: `packages/supporting/registry-client/specs/registry-openapi.json`
- Source: [`packages/supporting/registry-client/src/remote-archives-require-complete-responses.spec.ts`](../packages/supporting/registry-client/src/remote-archives-require-complete-responses.spec.ts)

##### Discovery without a type filter covers every Registry extension type

- Requirement: `registry-client/unfiltered-discovery-covers-every-registry-type`
- Owner: `registry-client`
- Statement: AXM shall treat an extension discovery request that names no extension type as a request for every extension type a Registry holds, on both the file and HTTP Registry transports.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Boundary rationale: A recorded directory tree and recorded HTTP requests expose which extension types each transport reads through the public client factory; no native file or network state is observed.
- Methods: example, contract
- Derived from: `packages/supporting/registry-client/specs/registry-openapi.json`
- Source: [`packages/supporting/registry-client/src/unfiltered-discovery-covers-every-registry-type.spec.ts`](../packages/supporting/registry-client/src/unfiltered-discovery-covers-every-registry-type.spec.ts)

##### Installer-owned version probes disable telemetry only in their children

- Requirement: `system/installability/native-installers-probe-without-telemetry`
- Owner: `cli-e2e`
- Statement: Every installer-owned AXM version probe shall receive AXM_TELEMETRY=0, including downloaded, existing, installed and PATH-resolved executables, and the installer shall preserve the caller's telemetry environment, including on probe failure.
- Class: functional
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: The public installer executes version-answering programs that record their child environment against a loopback artifact server.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/windows/installer-probe.windows.e2e.test.ts`](../apps/cli-e2e/src/windows/installer-probe.windows.e2e.test.ts) — PowerShell's parser loads the actual installer probe helper, which invokes a native fixture executable recording its environment; the caller's absent, empty and set values are compared after a failing probe. Full PowerShell/cmd installation remains in the installed-product lane.
- Source: [`apps/cli-e2e/src/installers/native-installers-probe-without-telemetry.spec.ts`](../apps/cli-e2e/src/installers/native-installers-probe-without-telemetry.spec.ts)

#### Quality

##### Changelog entries are read in time proportional to the file

- Requirement: `changelog/entries/parse-cost-follows-input-size`
- Owner: `extension-content`
- Statement: When reading a package's root CHANGELOG.md, AXM shall take time proportional to the file's length whatever its line lengths, whitespace runs, closing sequences, or number of headings, so that it reads the entries of a 1 MiB changelog within one second.
- Class: quality (performance)
- Role: interface
- Product goals: `trustworthy-distribution`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `changelog/entries/headings-lead-with-a-version`
- Assumptions: A changelog is publisher-authored text that reaches other workspaces through `axm update`, so its shape is chosen by whoever publishes it.
- Limitation: The evidence times adversarial 1 MiB files against a wall-clock budget rather than measuring growth across sizes; the shapes it samples took minutes to seconds under the quadratic reader this replaced. Retires when: A benchmark harness can assert growth rates for pure functions on the reference host.
- Source: [`packages/core/extension-content/src/changelog/parse-cost-follows-input-size.spec.ts`](../packages/core/extension-content/src/changelog/parse-cost-follows-input-size.spec.ts)

#### Constraints

##### Exact content admission binds each allowance to the submitted content

- Requirement: `registry/exact-content-preserves-authority`
- Owner: `registry-protocol`
- Statement: AXM shall accept an exact-content admission response only when every submitted caller key has exactly one outcome and every allowance echoes the submitted extension identity, publisher binding, version, and integrity, without treating selection evidence or a validity interval as content authorization.
- Class: constraint
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Source: [`packages/core/registry-protocol/src/unstable/registry/exact-content-preserves-authority.spec.ts`](../packages/core/registry-protocol/src/unstable/registry/exact-content-preserves-authority.spec.ts)

##### Publication-set digests follow versioned conformance vectors

- Requirement: `registry/publication-set-digests-follow-versioned-vectors`
- Owner: `registry-protocol`
- Statement: Publication descriptor and set digests shall match the byte-vendorable vectors published by the Registry protocol package regardless of input object-key, candidate, or pack-dependency order; absent optional fields shall be omitted and null optional fields rejected before hashing; and a digest algorithm change shall use a new contract identifier and vector format.
- Class: constraint
- Role: interface
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Source: [`packages/core/registry-protocol/src/unstable/registry/publication-set-digests-follow-versioned-vectors.spec.ts`](../packages/core/registry-protocol/src/unstable/registry/publication-set-digests-follow-versioned-vectors.spec.ts)

##### Publication sets support bounded catalogs of up to 200 candidates

- Requirement: `registry/publication-sets-support-bounded-catalogs`
- Owner: `registry-protocol`
- Statement: AXM shall accept publication-set-v2 descriptor sets containing up to 200 distinct valid candidates and validate their complete digest-bound admission responses; it shall reject sets containing more than 200 candidates before accepting admission evidence.
- Class: constraint
- Role: interface
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Source: [`packages/core/registry-protocol/src/unstable/registry/publication-sets-support-bounded-catalogs.spec.ts`](../packages/core/registry-protocol/src/unstable/registry/publication-sets-support-bounded-catalogs.spec.ts)

##### Resolution metadata keeps batch evidence complete and attributable

- Requirement: `registry/resolution-metadata-preserves-batch-evidence`
- Owner: `registry-protocol`
- Statement: A Registry batch metadata exchange shall use one unique caller key per bounded request item and exactly one outcome per key regardless of response order, shall distinguish complete metadata from a page requiring continuation, and shall reject a continued page whose revision differs from the request so AXM cannot select from incomplete or mixed evidence.
- Class: constraint
- Role: interface
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: memory; selection: per-change
- Methods: contract, example
- Source: [`packages/core/registry-protocol/src/unstable/registry/resolution-metadata-preserves-batch-evidence.spec.ts`](../packages/core/registry-protocol/src/unstable/registry/resolution-metadata-preserves-batch-evidence.spec.ts)

#### External conformance

##### Publishing is a write the publisher makes as themselves

- Requirement: `cli/publish/requires-a-signed-in-person`
- Owner: `workspace-features`
- Statement: AXM shall publish with the credential the invocation already holds — binding each archive upload to its previewed publication-set-v2 candidate through that credential, with the condition, publication-set digest, descriptor digest and resolved visibility, and reporting the Registry's acknowledged outcome — and, with no credential, shall report that the person is signed out, offer sign-in, dispatch no upload and create no server state.
- Class: external-conformance
- Role: interface
- Product goals: `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example, contract
- Derived from: `AgentXM Registry API 0.1.0`, `apps/cli/src/root/publish/command.test.ts`
- Supersedes: `cli/publish/uploads-the-reviewed-publication-set`
- Source: [`packages/core/workspace-features/src/publishing/authorization/publishing-requires-a-signed-in-person.spec.ts`](../packages/core/workspace-features/src/publishing/authorization/publishing-requires-a-signed-in-person.spec.ts)

### Goal: workspace-intent-fidelity

Workspace state always reflects explicitly expressed intent, authority, and ownership — never inference, accident, or unauthorized adoption.

#### Functional

##### Local checks observe selected state without acquisition, repair or runtime execution

- Requirement: `cli/check/is-local-and-read-only`
- Owner: `cli-e2e`
- Statement: When a local check assesses explicit subjects or all local subjects, AXM shall preserve domain state, perform no Registry assessment or credential refresh, acquire no missing content and execute no extension runtime, while reporting unresolved or incomplete selected evidence without a passing verdict.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: Separate CLI processes observe a native workspace while an independent HTTP Registry records requests, protected-state snapshots detect domain writes, and an executable MCP fixture would leave a marker if run.
- Methods: example
- Derived from: `docs/architecture/commands/overview.md`
- Assumptions: Startup update checks and telemetry are disabled in this isolated fixture; their separately owned delivery does not assess the Registry on behalf of check.
- Source: [`apps/cli-e2e/src/check-is-local-and-read-only.spec.ts`](../apps/cli-e2e/src/check-is-local-and-read-only.spec.ts)

##### Local check requires one explicit local selection

- Requirement: `cli/check/selection-is-explicit`
- Owner: `cli`
- Statement: Root and all typed check routes shall accept exact local identities, repeated paths, or all selection, reject mixed or nonlocal selectors before workspace construction, and show contextual usage without domain work when no selection is supplied.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts`](../apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts) — Typed inspection subprocesses resolve the actual authored manifest and an absent sibling in the selected workspace; ordinary check output records the selected assessment, strict policy, and path evidence.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts) — The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts) — Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
- Source: [`apps/cli/src/root/check/selection-is-explicit.spec.ts`](../apps/cli/src/root/check/selection-is-explicit.spec.ts)

##### The selected application home contains user resources

- Requirement: `cli/environment-relocates-user-resources`
- Owner: `cli-e2e`
- Statement: When AXM_USER_HOME is non-empty, AXM shall use that home for its user workspace, restricted-file credentials, pending device login, install metadata, and default self-managed executable without falling back to the platform home for those resources.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: Fresh CLI setup invocations establish relocated workspace placement; real credential, pending-login, and install-metadata services read and write disposable homes; the installer control establishes executable placement.
- Methods: example, decision-table
- Derived from: `apps/cli/help/topics/environment.md`, `packages/core/workspace-kernel/src/workspace-state/workspace/paths.test.ts`, `packages/supporting/registry-access/src/credentials/credential-store.test.ts`, `packages/supporting/registry-access/src/authentication/pending-device-login-store.test.ts`, `apps/cli/src/install-meta/install-meta.test.ts`, `apps/cli/src/environment-relocates-user-resources.test.ts`
- Open questions: What is the canonical restricted-file credential subdirectory? Earlier environment help named the .axm application home, while current storage uses .config/axm.; Should an empty AXM_USER_HOME use the platform home consistently for credentials and pending login as earlier environment help promised? Their current environment reader preserves an empty string.; Does AXM_USER_HOME also relocate platform-style caches? The cache resolver and its internal witness do so, while earlier environment help said platform caches keep platform locations.
- Limitation: The default executable example runs the actual shell installer only on macOS/Linux and uses a version-answering executable fixture. These examples supply no Windows process evidence for user-workspace, PowerShell/cmd default executable, or install-metadata relocation; direct live-adapter cases do not establish that process population. Retires when: Add equivalent populated platform-versus-application-home process controls for the supported Windows installer shells and built CLI, while retaining actual installed-binary evidence for product startup.
- Limitation: This owner concerns application resources, not the OS keychain. It does not claim that AXM_USER_HOME changes the logged-in operating-system account or keychain namespace. Retires when: Retain that ownership distinction while changes to the application-home implementation are reviewed.
- Source: [`apps/cli-e2e/src/environment-relocates-user-resources.spec.ts`](../apps/cli-e2e/src/environment-relocates-user-resources.spec.ts)

##### Extension inventories share item identity, source, and management fields

- Requirement: `cli/inventories/use-one-item-and-envelope-contract`
- Owner: `workspace-features`
- Statement: Root and typed extension inventories shall share a schema-backed item core identifying type, local name, scope, optional fully qualified identity and version, flat management, installation, activation, structured source, distinct logical agent identities for each of the configured and observed associations irrespective of discovery multiplicity, and explicit inspection state with detailed findings only when requested, and an envelope with filter, selected and total counts, and management counts, while retaining type-specific facts and omitting superseded identity, classification, source-type, and internal-origin fields.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: decision-table, contract
- Additional evidence: process via [`apps/cli-e2e/src/logical-agent-inventory.e2e.test.ts`](../apps/cli-e2e/src/logical-agent-inventory.e2e.test.ts) — A Skill installed from a controlled Registry is visible through overlapping native discovery routes. Root and typed list and show must agree on distinct agents even after the Registry is removed.
- Source: [`packages/core/workspace-features/src/inspection/inventories-use-one-item-and-envelope-contract.spec.ts`](../packages/core/workspace-features/src/inspection/inventories-use-one-item-and-envelope-contract.spec.ts)

##### Git currency compares advertised branch tips without acquiring content

- Requirement: `cli/list/assesses-advertised-git-revisions`
- Owner: `workspace-features`
- Statement: When checking Git currency, AXM shall report movement of the selected branch or default HEAD by comparing its advertised commit with the accepted commit, even when a package tree is unchanged. This describes a resolution change only. Tags and commits remain pinned. An unavailable or unadvertised branch shall leave currency unknown. Inspection shall not check out package content.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: A real local Git daemon advertises distinct branches, package trees and a tag to the production Git transport.
- Methods: example
- Derived from: `cli/update/advances-resolution-within-intent`
- Additional evidence: process via [`apps/cli-e2e/src/update-source-selection.e2e.test.ts`](../apps/cli-e2e/src/update-source-selection.e2e.test.ts) — Compiled installation records two packages from a real Git repository. Preview and execution consume those declarations, with daemon requests counted for shared currency and empty selections.
- Source: [`packages/core/workspace-features/src/inspection/extension-list/assesses-advertised-git-revisions.spec.ts`](../packages/core/workspace-features/src/inspection/extension-list/assesses-advertised-git-revisions.spec.ts)

##### Native MCP adoption preserves or refuses every invocation field

- Requirement: `cli/mcps/adopt/preserves-or-refuses-native-semantics`
- Owner: `workspace-features`
- Statement: AXM shall adopt native MCP configuration only when every field's supported transport, literal or symbolic value, activation and directory meaning can be preserved, and shall report unsupported fields and literal credentials without silently replacing or dropping them.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Supersedes: `cli/mcps/import/preserves-or-refuses-native-semantics`
- Source: [`packages/core/workspace-features/src/configuration/mcp-adoption/preserves-or-refuses-native-semantics.spec.ts`](../packages/core/workspace-features/src/configuration/mcp-adoption/preserves-or-refuses-native-semantics.spec.ts)

##### MCP connections preserve explicit invocation meaning

- Requirement: `cli/mcps/connection-preserves-runtime-meaning`
- Owner: `workspace-kernel`
- Statement: AXM shall preserve the explicitly declared transport, executable, ordered arguments, directory base and literal or symbolic values of an MCP connection, without shell splitting, environment resolution or URL-based transport inference, while reserving protocol metadata including Mcp-Param-* for the host.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/connection-preserves-runtime-meaning.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/connection-preserves-runtime-meaning.spec.ts)

##### MCP credentials remain owned by the native host

- Requirement: `cli/mcps/credentials-remain-host-owned`
- Owner: `workspace-kernel`
- Statement: AXM shall accept MCP credentials only as symbolic native environment references or native OAuth intent, refuse known credentials in literal configuration, URLs and process arguments, and project credential references without obtaining or storing their values. MCP lifecycle operations shall neither depend on nor erase OS credential entries.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Supersedes: `cli/mcps/secret-namespaces-include-local-and-source-identity`
- Additional evidence: process via [`apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts) — Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/credentials-remain-host-owned.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/credentials-remain-host-owned.spec.ts)

##### MCP entries declare an explicit connection or a sourced distribution

- Requirement: `cli/mcps/entries-declare-exactly-one-transport`
- Owner: `workspace-kernel`
- Statement: An MCP settings entry shall declare either one explicit inline transport or one source with distribution preferences; a source-less preference shall configure only a Pack-supplied member, and ambiguous, legacy or unknown fields shall be refused without rewriting the user's file.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Boundary rationale: Settings decoding decides whether authored invocation intent is accepted.
- Methods: decision-table
- Derived from: `cli/mcps/inline-authority-is-operation-coherent`, `cli/invalid-workspace-state-gates-operations`
- Supersedes: `cli/mcps/inline-authority-is-operation-coherent`
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/settings/mcp-entries-declare-exactly-one-transport.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/settings/mcp-entries-declare-exactly-one-transport.spec.ts)

##### MCP inspection is passive and distinguishes runtime evidence

- Requirement: `cli/mcps/inspection-does-not-execute-or-claim-runtime-health`
- Owner: `workspace-features`
- Statement: AXM MCP inspection shall report configuration, managed output and readiness separately from runtime, leave runtime not checked, and describe host actions without launching a process, contacting the server, resolving credential values or mutating configuration.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example
- Source: [`packages/core/workspace-features/src/inspection/show/inspection-does-not-execute-or-claim-runtime-health.spec.ts`](../packages/core/workspace-features/src/inspection/show/inspection-does-not-execute-or-claim-runtime-health.spec.ts)

##### Locally named MCP install requests are validated before any workspace change

- Requirement: `cli/mcps/install/local-name-requests-are-validated-before-any-change`
- Owner: `workspace-features`
- Statement: When an MCP install names a local connection, AXM shall reject the request before any workspace change, with an error naming the violated rule, if the local name is invalid, the name is already owned by a different source, or the requested version constraint does not intersect the constraints the source's other origins already declare.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production acquisition, state capture and settlement share a native temporary workspace and file Registry; accepted resolutions and realized output bytes are observed on disk.
- Methods: decision-table, example
- Derived from: `cli/mcps/install/local-connection-names-share-source-resolution`
- Source: [`packages/core/workspace-features/src/lifecycle/install/mcp-connections/local-name-requests-are-validated-before-any-change.spec.ts`](../packages/core/workspace-features/src/lifecycle/install/mcp-connections/local-name-requests-are-validated-before-any-change.spec.ts)

##### The machine MCP inventory distinguishes local connection identity from source resolution

- Requirement: `cli/mcps/list/local-name-source-and-resolution-are-distinct`
- Owner: `workspace-features`
- Statement: When listing MCP connections, AXM shall report each local name and source separately, including aliases sharing a package. Package-backed connections shall report package installation and resolution. Inline connections shall report observed native configuration presence instead (null when unreadable and no positive observation exists), omitting installation, version, resolution and source lock claims from list and show. Canonical package observations shall count only for connections bound to the observed source, even when another Registry publishes the same qualified name. Show --all shall report every configured agent's outcome for the connection — naming an agent that cannot represent it as unsupported rather than omitting it.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.
- Methods: example, contract
- Derived from: `packages/core/workspace-features/src/inspection/inventory-document.ts`, `cli/mcps/projects-to-every-configured-agent`
- Source: [`packages/core/workspace-features/src/inspection/mcps/local-name-source-and-resolution-are-distinct.spec.ts`](../packages/core/workspace-features/src/inspection/mcps/local-name-source-and-resolution-are-distinct.spec.ts)

##### Native MCP projection refuses semantic loss

- Requirement: `cli/mcps/projection-refuses-semantic-loss`
- Owner: `workspace-kernel`
- Statement: AXM shall render one explicitly selected MCP invocation using the target host's supported per-field semantics, preserve literal tokens and native credential references, and refuse unrepresentable transports, interpolation and execution syntax without shims.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/projection-refuses-semantic-loss.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/projection-refuses-semantic-loss.spec.ts)

##### MCP bindings honor the selected distribution's input semantics

- Requirement: `cli/mcps/selected-distribution-inputs-follow-registry-semantics`
- Owner: `workspace-kernel`
- Statement: AXM shall bind only inputs of the selected distribution through unique scoped locators, preserve fixed values, defaults, optional omission and repeated argument order, and refuse unused, ambiguous or unsafe bindings before settlement.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Additional evidence: process via [`apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts) — Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/selected-distribution-inputs-follow-registry-semantics.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/selected-distribution-inputs-follow-registry-semantics.spec.ts)

##### Path inspection keeps package boundaries and unowned content explicit

- Requirement: `cli/show/bounds-path-ownership`
- Owner: `workspace-features`
- Statement: AXM shall resolve contained local paths only through established package or native ownership boundaries, preserve their lexical and resolved addresses, and report existing unowned content without assigning it an editable package owner.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace queries inspect native paths and an escaping symlink in an isolated filesystem fixture.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts`](../apps/cli-e2e/src/typed-workspace-paths.e2e.test.ts) — Typed inspection subprocesses resolve the actual authored manifest and an absent sibling in the selected workspace; ordinary check output records the selected assessment, strict policy, and path evidence.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-hook-observations.e2e.test.ts) — The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.
- Additional evidence: process via [`apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts`](../apps/cli-e2e/src/workspace-mcp-observations.e2e.test.ts) — Independent readback compares desired connections with native projections. The installed CLI resolves two local names from one source, exposes both distribution choices and rejects a changed or unsupported input.
- Source: [`packages/core/workspace-features/src/inspection/show/local-inspection-bounds-path-ownership.spec.ts`](../packages/core/workspace-features/src/inspection/show/local-inspection-bounds-path-ownership.spec.ts)

##### Local inspection distinguishes desired routes, shared consumers, and accepted records

- Requirement: `cli/show/explains-independent-retention`
- Owner: `workspace-features`
- Statement: Local inspection shall report every established direct and Pack retention route and shared package consumer independently, without treating an accepted-only record as desired or physically present.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Real workspace readers join isolated authored Pack manifests, declarations and accepted rows; examples observe emitted facts without reconstructing private lock keys.
- Methods: example
- Source: [`packages/core/workspace-features/src/inspection/show/local-inspection-explains-independent-retention.spec.ts`](../packages/core/workspace-features/src/inspection/show/local-inspection-explains-independent-retention.spec.ts)

##### Incomplete Pack observations retain justified local facts

- Requirement: `cli/show/keeps-incomplete-pack-evidence`
- Owner: `workspace-features`
- Statement: When a configured Pack manifest is absent or malformed, local inspection shall retain established identity, declarations, editing authority and accepted facts while reporting incomplete membership and observation coverage.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services observe a damaged authored Pack manifest without acquiring or rewriting content.
- Methods: example
- Source: [`packages/core/workspace-features/src/inspection/show/local-inspection-keeps-incomplete-pack-evidence.spec.ts`](../packages/core/workspace-features/src/inspection/show/local-inspection-keeps-incomplete-pack-evidence.spec.ts)

##### Local inspection preserves each exact request and deduplicates subjects

- Requirement: `cli/show/preserves-request-outcomes`
- Owner: `workspace-features`
- Statement: AXM shall resolve exact local inspection requests only in the selected scope and types, retain successful answers and each unresolved request in input order, and inspect repeated matching subjects once. An identifiable local declaration whose source authority is unresolved shall remain inspectable with unknown editing authority and no invented edit address. Per-agent facts inherit the enclosing subject's type and local name without repeating them; configuration, managed output, readiness and runtime evidence remain explicit.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace queries observe isolated native filesystem fixtures; these examples do not establish process-level parser or exit behavior.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/local-inspection.e2e.test.ts`](../apps/cli-e2e/src/local-inspection.e2e.test.ts) — The assembled CLI parses root and typed selectors in the chosen directory, returns equal full documents, and reports completed-query process exits for a conflict and a partial batch containing an exact miss.
- Source: [`packages/core/workspace-features/src/inspection/show/local-inspection-preserves-request-outcomes.spec.ts`](../packages/core/workspace-features/src/inspection/show/local-inspection-preserves-request-outcomes.spec.ts)

##### Local inspection requires one exact selection mode

- Requirement: `cli/show/selection-is-explicit`
- Owner: `cli`
- Statement: Root and typed show commands shall accept ordered exact identities, repeated paths, or all selection, reject mixed modes and release or glob selectors before workspace construction, and display contextual usage when no selection is supplied.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/local-inspection.e2e.test.ts`](../apps/cli-e2e/src/local-inspection.e2e.test.ts) — The assembled CLI parses root and typed selectors in the chosen directory, returns equal full documents, and reports completed-query process exits for a conflict and a partial batch containing an exact miss.
- Source: [`apps/cli/src/root/show/selection-is-explicit.spec.ts`](../apps/cli/src/root/show/selection-is-explicit.spec.ts)

##### A sync check reports whether managed output needs updating

- Requirement: `cli/sync/check-reports-convergence`
- Owner: `cli-e2e`
- Statement: When sync --preview --fail-on-change can assess workspace, type or target reconciliation, AXM shall return exit status 0 with a no-op result when no reconciliation is needed and exit status 1 with divergence and the complete preview plan when changes are needed.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: process; selection: per-change
- Boundary rationale: Separate invocations of the built CLI expose the exit status and machine result consumed by automation, including the distinction between an ordinary preview and a convergence check against the same persisted workspace.
- Methods: example
- Derived from: `cli/sync/preview-is-pure`, `apps/cli/src/root/sync/handler.test.ts`, `apps/cli/help/topics/workspace-state.md`
- Source: [`apps/cli-e2e/src/sync-check-reports-convergence.spec.ts`](../apps/cli-e2e/src/sync-check-reports-convergence.spec.ts)

##### Type inventories report local extension state

- Requirement: `cli/type-lists-report-local-state`
- Owner: `workspace-features`
- Statement: When listing skills, subagents, rules, hooks, or packs, AXM shall report the selected type’s current local entries with their management classification, installation state, and source observation, including configured entries that are disabled or absent. When show --all is requested, native observations shall distinguish configured consumers from potential readers and report currency only when the native unit has verified ownership and matches the desired content; identical bytes at an unrelated symlink target shall not establish currency.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/skills/list.test.ts`, `cli/list/reports-the-cross-type-inventory`, `packages/core/workspace-features/src/inspection/type-list/type-lists.ts`
- Additional evidence: process via [`apps/cli-e2e/src/skills.e2e.test.ts`](../apps/cli-e2e/src/skills.e2e.test.ts) — Runs real skills update and publish commands, proving local-source advancement plus Git HEAD source review, explicit warning acceptance, process exit codes, machine output, and Registry effects; its imported cli-commands/skills/list/command.e2e.ts scenarios additionally observe inventory before setup, user-scope discovery, and a malformed lockfile, and the imported uninstall scenario observes an install/uninstall journey. Execution is attributed to this Vitest entrypoint, with imported source bytes included in the repository execution inputs.
- Source: [`packages/core/workspace-features/src/inspection/type-lists-report-local-state.spec.ts`](../packages/core/workspace-features/src/inspection/type-lists-report-local-state.spec.ts)

##### Type inspection distinguishes source and observed version

- Requirement: `cli/type-shows-report-source-and-version`
- Owner: `workspace-features`
- Statement: When inspecting one configured skill, package-backed MCP connection, subagent, rule, hook, or Knowledge bundle, AXM shall report its local identity, activation, source, and accepted version separately from the matching observed manifest version.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: example
- Derived from: `apps/cli/src/root/shared/extension-show.test.ts`, `packages/core/workspace-features/src/inspection/show/local-inspection.ts`
- Source: [`packages/core/workspace-features/src/inspection/type-shows-report-source-and-version.spec.ts`](../packages/core/workspace-features/src/inspection/type-shows-report-source-and-version.spec.ts)

##### Typed inspection reports the shared agent output status contract

- Requirement: `cli/typed-shows/use-shared-agent-outcomes`
- Owner: `workspace-features`
- Statement: Every typed show result shall report each subject's agent output statuses in a common collection, supplying extension type and name once through the enclosing subject identity while retaining agent identity, lifecycle outcome, bounded reason code, and optional inspection detail. Native evidence and reader declarations shall resolve through the document's result-local tables. Per-agent rows shall omit repeated extension identity and the superseded agent and status representation.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
- Methods: decision-table, contract
- Source: [`packages/core/workspace-features/src/inspection/typed-shows-use-shared-agent-outcomes.spec.ts`](../packages/core/workspace-features/src/inspection/typed-shows-use-shared-agent-outcomes.spec.ts)

##### Root uninstall requires an unversioned extension identity

- Requirement: `cli/uninstall/rejects-versioned-root-targets`
- Owner: `workspace-features`
- Statement: Root uninstall shall accept an unversioned extension FQN. A supplied version or version constraint shall produce a usage error before workspace removal, explain the unversioned FQN grammar, and suggest the same extension without its version suffix.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Additional evidence: process via [`apps/cli-e2e/src/root-uninstall.e2e.test.ts`](../apps/cli-e2e/src/root-uninstall.e2e.test.ts) — Runs the real CLI against a published file registry, proving root and type-specific uninstall parity, the machine result document, exit codes, second-pass no-op state, and root retirement of a pack whose manifest is unreadable, which in-memory execution cannot observe. It also observes that root uninstall refuses a versioned target without changing workspace bytes.
- Source: [`packages/core/workspace-features/src/lifecycle/uninstall/rejects-versioned-root-targets.spec.ts`](../packages/core/workspace-features/src/lifecycle/uninstall/rejects-versioned-root-targets.spec.ts)

##### Visibility status supplies repository intent and reports the Registry evaluation

- Requirement: `cli/visibility/status/reports-repository-intent-and-registry-evaluation`
- Owner: `workspace-features`
- Statement: For a project-scoped visibility status request, AXM shall submit the manifest visibility intent when present, otherwise the workspace default when present, otherwise no intent, and report the selected extension's Registry evaluation through the AgentXM Registry API 0.1.0 contract.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: platform; selection: per-change
- Boundary rationale: Production visibility reads authored manifests and settings from native temporary directories; the HTTP service port records Registry requests without a live service.
- Methods: decision-table, contract
- Derived from: `apps/cli/src/root/visibility/handler.ts`, `packages/core/registry-protocol/src/unstable/publish/visibility.ts`
- Source: [`packages/core/workspace-features/src/publishing/visibility/status-reports-repository-intent-and-registry-evaluation.spec.ts`](../packages/core/workspace-features/src/publishing/visibility/status-reports-repository-intent-and-registry-evaluation.spec.ts)

##### Unreadable user-home configuration blocks workspace work

- Requirement: `cli/workspace/unreadable-user-home-prevents-work`
- Owner: `workspace-features`
- Statement: When AXM's user-home configuration source cannot be read, workspace location and setup preparation shall return the configuration failure before inspecting or modifying workspace files, without falling back to a different user home.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Source: [`packages/core/workspace-features/src/configuration/setup/unreadable-user-home-prevents-work.spec.ts`](../packages/core/workspace-features/src/configuration/setup/unreadable-user-home-prevents-work.spec.ts)

##### A malformed extension name is rejected with a typed failure naming the input

- Requirement: `extension-identity/malformed-names-are-rejected`
- Owner: `extension-model`
- Statement: A reference that does not match the extension name grammar, including any bare name, shall be rejected with a typed failure that preserves the offending input.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table, property, example
- Source: [`packages/core/extension-model/src/unstable/extensions/malformed-names-are-rejected.spec.ts`](../packages/core/extension-model/src/unstable/extensions/malformed-names-are-rejected.spec.ts)

##### An accepted settings document re-encodes exactly as it was authored

- Requirement: `settings-contract/accepted-settings-round-trip-losslessly`
- Owner: `workspace-kernel`
- Statement: A settings document the product accepts shall re-encode to exactly the authored document, including entries in object form and content the product does not recognize.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `settings-contract/saving-settings-preserves-authored-formatting`
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/settings/accepted-settings-round-trip-losslessly.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/settings/accepted-settings-round-trip-losslessly.spec.ts)

##### Workspace settings select agents only through the workspace agent list

- Requirement: `settings-contract/agent-membership-is-the-only-agent-selection`
- Owner: `workspace-kernel`
- Statement: Workspace settings shall express agent selection only through the workspace agent list, and shall reject an extension entry that declares its own agent subset with an error naming that key.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: example, contract
- Derived from: `settings-contract/published-settings-schema-agrees-with-accepted-input`, `cli/settings-validity-gates-operations`
- Assumptions: The product reads settings with excess keys treated as errors, so decoding here with the same option observes the product's acceptance boundary.
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/settings/agent-membership-is-the-only-agent-selection.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/settings/agent-membership-is-the-only-agent-selection.spec.ts)

##### Saving settings preserves authored formatting, ordering, and unrecognized content

- Requirement: `settings-contract/saving-settings-preserves-authored-formatting`
- Owner: `workspace-kernel`
- Statement: When the product saves settings back to axm.json, it shall preserve the authored indentation, key order, and unrecognized content, and rewriting unchanged settings shall leave the file byte-identical.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production settings persistence reads and rewrites a native settings document; exact authored bytes establish formatting and unrelated-content preservation.
- Methods: golden-output, example
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/settings/saving-settings-preserves-authored-formatting.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/settings/saving-settings-preserves-authored-formatting.spec.ts)

##### Skill content names its native directory independently of package identity

- Requirement: `skills/identity/content-names-native-directories`
- Owner: `extension-content`
- Statement: AXM shall use a skill's declared name unchanged as its native directory name when it is a safe portable path component, otherwise use the selected source or package identity as a stable safe fallback, without rewriting skill content or deriving the name from an envelope's src directory.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `extension-adoption`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Source: [`packages/core/extension-content/src/content/skill-directory-name.spec.ts`](../packages/core/extension-content/src/content/skill-directory-name.spec.ts)

##### Inventory reports as leftover exactly the installed extensions desired state no longer reaches

- Requirement: `workspace-inventory/leftover-follows-desired-state-reachability`
- Owner: `workspace-features`
- Statement: When an extension proven by accepted metadata in the install root is reached by no desired route, the workspace inventory shall classify it as leftover; it shall classify as leftover no extension a desired route reaches and none while desired state is incomplete or accepted ownership is absent; and the extensions it names as leftover shall be the extensions the install-root observation names, so list, lint and sync agree.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Production reconciliation reads native workspace state and realizes files and links; snapshots and generation records observe preservation, refusal and convergence.
- Methods: example, decision-table
- Derived from: `cli/sync/removes-leftover-installed-packages`, `cli/lint/reports-installed-but-not-configured`, `cli/lock-state-never-creates-reachability`
- Source: [`packages/core/workspace-features/src/sync/leftover-follows-desired-state-reachability.spec.ts`](../packages/core/workspace-features/src/sync/leftover-follows-desired-state-reachability.spec.ts)

##### Incomplete workspace observations identify unreadable paths

- Requirement: `workspace-inventory/unreadable-paths-remain-visible`
- Owner: `workspace-kernel`
- Statement: When filesystem access prevents observing part of a workspace, its inventory shall retain healthy observations and report a diagnostic identifying the unreadable path.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: decision-table, example
- Source: [`packages/core/workspace-kernel/src/workspace-state/observed/workspace-inventory-reports-unreadable-paths.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/observed/workspace-inventory-reports-unreadable-paths.spec.ts)

##### Agent output statuses reference native units by scope and structured address

- Requirement: `workspace/agent-outcomes/reference-native-units-by-address`
- Owner: `workspace-kernel`
- Statement: An agent output status that refers to native ownership units shall identify each unit through a collection of references containing its project or user scope and structured entry, file, key-path, or region address, preserving selector boundaries without requiring a second JSON parse.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Source: [`packages/core/workspace-kernel/src/operations/agent-outcomes-reference-native-units-by-address.spec.ts`](../packages/core/workspace-kernel/src/operations/agent-outcomes-reference-native-units-by-address.spec.ts)

##### Agent output statuses use one bounded published vocabulary

- Requirement: `workspace/agent-outcomes/use-published-vocabulary`
- Owner: `workspace-kernel`
- Statement: Every agent output status shall identify its extension and agent, use one of the six published lifecycle outcomes and a reason from the shared published reason-code enum, and reject unknown outcomes or reasons.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: decision-table, contract
- Source: [`packages/core/workspace-kernel/src/operations/agent-outcomes-use-published-vocabulary.spec.ts`](../packages/core/workspace-kernel/src/operations/agent-outcomes-use-published-vocabulary.spec.ts)

##### Native documents share complete evidence with explicit availability applicability

- Requirement: `workspace/native-documents/share-complete-evidence`
- Owner: `workspace-kernel`
- Statement: A native result document shall represent each identical evidence record and ordered reader declaration once through resolvable result-local references, distinguish conflicting observations and operation phases at the same address, and preserve declared readers, configured consumers, policy, ownership proof, mechanism, state, and explicit availability observations while expressing a shared unverified declaration once with its exact reason and applicability. Actual observations and exceptions shall remain attached to their native evidence record.
- Class: functional
- Role: interface
- Product goals: `workspace-intent-fidelity`, `machine-automation`
- Boundary: memory; selection: per-change
- Methods: decision-table
- Source: [`packages/core/workspace-kernel/src/locations/native-documents-share-complete-evidence.spec.ts`](../packages/core/workspace-kernel/src/locations/native-documents-share-complete-evidence.spec.ts)

## Supporting system behavior

### Goal: agent-interoperability

Configured extensions realize correctly and completely for every configured coding agent's native surfaces.

#### Functional

##### Shared instruction-surface writes update owned aliases

- Requirement: `workspace/instructions/aliases-follow-shared-surface-writes`
- Owner: `workspace-features`
- Statement: When an operation rewrites a contributed region of the canonical instruction file while instruction-file management is enabled, AXM shall leave every owned alias current in that same operation and shall refuse the operation before writing when an alias target is unowned or the managed ignore region is unrecognizable.
- Class: functional
- Role: supporting
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Lifecycle operations and scoped sync write real workspace files; the examples inspect the canonical file and alias after the same transaction.
- Methods: example
- Source: [`packages/core/workspace-features/src/lifecycle/activation/aliases-follow-shared-surface-writes.spec.ts`](../packages/core/workspace-features/src/lifecycle/activation/aliases-follow-shared-surface-writes.spec.ts)

##### Instruction projections remain within their observed native authority

- Requirement: `workspace/instructions/respects-native-authority-and-observation`
- Owner: `workspace-kernel`
- Statement: AXM shall bound instruction reads and mutations to the selected native authority, prove immediate alias ownership, and preserve changes made after its observation.
- Class: functional
- Role: supporting
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real filesystem aliases and foreign edits expose unsafe native instruction reads and writes.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/projection/instructions/native-instruction-boundaries.spec.ts`](../packages/core/workspace-kernel/src/projection/instructions/native-instruction-boundaries.spec.ts)

##### MCP availability preserves every destination and unresolved native support

- Requirement: `workspace/mcps/native-availability-keeps-unverified-destinations`
- Owner: `workspace-kernel`
- Statement: AXM shall distinguish unavailable native MCP support from known support whose writer or destination is unverified, retain every selected native destination in its plan, and never report an unresolved destination as current or successfully removed.
- Class: functional
- Role: supporting
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Captured native configuration roots and temporary files distinguish unresolved paths from absent native output.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/projection/mcps/native-mcp-availability.spec.ts`](../packages/core/workspace-kernel/src/projection/mcps/native-mcp-availability.spec.ts)

##### MCP withdrawal groups physical consumers before any native mutation

- Requirement: `workspace/mcps/removes-shared-native-containers-once`
- Owner: `workspace-kernel`
- Statement: AXM shall preflight all co-reader native container contracts before withdrawing MCP entries, mutate each shared physical file once, and preserve alias routes, unselected values, and native containers without ownership receipts.
- Class: functional
- Role: supporting
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real native config files and links reveal duplicate publication and incomplete preflight.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/projection/mcps/removes-shared-native-containers-once.spec.ts`](../packages/core/workspace-kernel/src/projection/mcps/removes-shared-native-containers-once.spec.ts)

##### Shared MCP declarations authorize entries under compatible readers

- Requirement: `workspace/mcps/shared-native-writes-require-compatible-authority`
- Owner: `workspace-kernel`
- Statement: AXM shall write each physical MCP file once only when its complete format, declared servers-container path, and rendered entry satisfy the configured applicable native readers, with other catalog readers reported only as potential readers, and a validated declaration authorizes creation or complete replacement of its named entry independently of native ownership metadata; compatible aliases of the same interpreted container shall remain one declaration on repetition, while alias escapes and stale import candidates shall leave native files unchanged. For Antigravity, AXM shall preserve explicit working directories, write Streamable HTTP using the canonical endpoint field and refuse legacy SSE or replacement that could lose native options.
- Class: functional
- Role: supporting
- Product goals: `agent-interoperability`, `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Temporary native files and symbolic links expose physical sharing, unowned entries, and stale adoption.
- Methods: example, decision-table
- Derived from: `cli/mcps/projects-to-every-configured-agent`
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/shared-native-writes-require-compatible-authority.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/shared-native-writes-require-compatible-authority.spec.ts)

### Goal: authoring-and-creation

Extension authors can create, evolve, and version workspace-authored extensions with explicit authority transitions.

#### Functional

##### Authored content is preflighted against native co-readers before publication

- Requirement: `cli/authoring/refuses-incompatible-native-readers-before-source-publication`
- Owner: `workspace-features`
- Statement: Before creating, forking, or adopting enabled Hook, Rule, or Knowledge content, AXM shall validate the complete proposed native projection against each configured applicable reader of its physical file and shall refuse incompatible projections without changing source content, canonical content, settings, or accepted resolutions.
- Class: functional
- Role: supporting
- Product goals: `authoring-and-creation`, `workspace-intent-fidelity`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Real staged packages and physical aliases expose whether validation precedes publication or source movement.
- Methods: decision-table
- Derived from: `cli/install/preserves-unrelated-and-unowned-state`
- Source: [`packages/core/workspace-features/src/authoring/refuses-incompatible-native-readers-before-source-publication.spec.ts`](../packages/core/workspace-features/src/authoring/refuses-incompatible-native-readers-before-source-publication.spec.ts)

### Goal: dependable-change-process

Changes and releases land through the governed repository process with required evidence and human approval.

#### Functional

##### Reviewers can judge two real transfers before learning their order

- Requirement: `tooling/terminal-lab-blind-transfers`
- Owner: `cli-e2e`
- Statement: The lab shall run one steady and one paused transfer of the same archive in random order in fresh projects, revealing the order only after both commands succeed, the server confirms both schedules and the reviewer answers.
- Class: functional
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: process; selection: per-change
- Boundary rationale: A PTY captures everything the reviewer can see before answering, including live CLI output, and the server supplies evidence independent of the CLI. One trial cannot establish the distribution of orders or whether a reviewer can distinguish them.
- Methods: example
- Derived from: `tooling/terminal-lab-live-scenarios`
- Source: [`apps/cli-e2e/src/terminal-lab-comparison.spec.ts`](../apps/cli-e2e/src/terminal-lab-comparison.spec.ts)

##### The terminal lab runs the source CLI in disposable projects through exit

- Requirement: `tooling/terminal-lab-live-scenarios`
- Owner: `cli-e2e`
- Statement: Named live scenarios shall run the source CLI with isolated project and home state, preserve direct output channels and command outcomes, deliver scripted Ctrl+C as a signal during work or a key to a raw prompt, distinguish completed inspection from failed input or capture, and release temporary resources after success, failure or interruption. Recovery shall reuse the affected project only on explicit selection.
- Class: functional
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: process; selection: per-change
- Boundary rationale: The lab itself runs from source. Child stream routing, real registry traffic, signals, terminal input and cleanup require separate processes and native files.
- Methods: example
- Derived from: `tooling/terminal-lab-observations`
- Source: [`apps/cli-e2e/src/terminal-lab.spec.ts`](../apps/cli-e2e/src/terminal-lab.spec.ts)

##### Terminal inspections distinguish fixture evidence, visible silence and protected changes

- Requirement: `tooling/terminal-lab-observations`
- Owner: `cli`
- Statement: The lab shall distinguish a requested retry or transfer schedule from matching observed traffic, account for silence from launch through the first and last visible changes to exit, and report protected workspace differences by path and change kind without file contents.
- Class: functional
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: memory; selection: per-change
- Boundary rationale: Recorded requests, elapsed times and snapshots isolate the evidence rules from scheduling and terminal rendering. Process runs establish how the observations are gathered.
- Methods: example
- Source: [`apps/cli/src/test-support/lab/observations.spec.ts`](../apps/cli/src/test-support/lab/observations.spec.ts)

##### The terminal lab reproduces fast, slow, interrupted and overlapping work

- Requirement: `tooling/terminal-progress-scenarios`
- Owner: `cli`
- Statement: The terminal lab shall provide replayable operation timelines for fast success, delayed startup, work without a known total, measured progress, a stall followed by recovery, a successful retry, workspace contention and concurrent work with partial failure.
- Class: functional
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: memory; selection: per-change
- Boundary rationale: The screen folds synthetic lifecycle events at selected times. These examples establish the work available to the renderer, independent of terminal timing and network behavior.
- Methods: example
- Derived from: `cli/activity-reports-observed-work`
- Source: [`apps/cli/src/test-support/gallery/samples/timed-operations.spec.ts`](../apps/cli/src/test-support/gallery/samples/timed-operations.spec.ts)

#### Quality

##### Local registry network profiles are explicit and isolated

- Requirement: `tooling/registry-network-profiles`
- Owner: `axm`
- Statement: The development registry network workflow shall configure explicit loopback latency profiles, report actual proxy configuration, isolate worktree ownership, and remove only its own proxy without modifying CLI settings or admitting partially configured traffic.
- Class: quality (reliability)
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: memory; selection: per-change
- Boundary rationale: The real Effect controller talks through the HTTP client to an in-memory Toxiproxy API substitute. This establishes request ordering and ownership, not native proxy latency, reachability, or platform support.
- Methods: example
- Source: [`scripts/registry-network.spec.ts`](../scripts/registry-network.spec.ts)

#### Constraints

##### The tracked Registry contract matches its recorded digest

- Requirement: `registry-client/contract-snapshot-matches-its-recorded-digest`
- Owner: `registry-client`
- Statement: The tracked Registry contract document shall be stored in its canonical form, two-space indented JSON followed by a newline, and its SHA-256 digest shall equal the digest recorded beside it, so the contract the client is generated from can be compared with the contract a Registry serves.
- Class: constraint
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: Only the committed contract snapshot and the committed digest record show which Registry contract the public client was generated from.
- Methods: contract
- Derived from: `packages/supporting/registry-client/scripts/sync-registry-spec.ts`
- Source: [`packages/supporting/registry-client/src/registry-contract-snapshot-matches-its-recorded-digest.spec.ts`](../packages/supporting/registry-client/src/registry-contract-snapshot-matches-its-recorded-digest.spec.ts)

##### The public system depends on private platform responsibilities only through published contracts

- Requirement: `system/architecture/public-system-depends-only-on-published-contracts`
- Owner: `axm`
- Statement: The public AXM system shall depend on private platform responsibilities only through published packages and through clients generated from contract documents tracked in this repository, and no workspace package shall reference a private package or a filesystem path outside the repository.
- Class: constraint
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: Only the committed package manifests, the tracked contract documents, and the tracked generated clients show what the public system actually depends on.
- Methods: contract
- Source: [`scripts/public-system-depends-only-on-published-contracts.spec.ts`](../scripts/public-system-depends-only-on-published-contracts.spec.ts)

#### Process

##### End-to-end suites reach the product only as a shipped artifact, never as imported code

- Requirement: `system/architecture/e2e-observes-only-shipped-artifacts`
- Owner: `cli-e2e`
- Statement: End-to-end test projects shall exercise AXM only through its shipped artifacts and shall not declare a dependency on, or a project reference to, any product source package.
- Class: process
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: Only the committed package manifests and TypeScript project references of the end-to-end projects show whether they reach product source directly.
- Methods: contract
- Assumptions: The module-boundary lint gate declared as bound evidence runs on every change through the required aggregate check.
- Bound evidence: `lint: @nx/enforce-module-boundaries` — Rejects workspace imports from end-to-end and test-support projects into product source packages, and relative imports that cross a project root, leaving the built CLI output path as the only sanctioned way to reach the shipped surface.
- Source: [`apps/cli-e2e/src/e2e-observes-only-shipped-artifacts.spec.ts`](../apps/cli-e2e/src/e2e-observes-only-shipped-artifacts.spec.ts)

##### Pre-launch contract changes land as one coherent break without compatibility paths

- Requirement: `system/process/pre-launch-changes-stay-coherent`
- Owner: `axm`
- Statement: Until public launch, a contract change shall land as one coherent break that updates every affected producer, consumer, test, fixture, and document together, and shall not add compatibility shims, aliases, dual paths, or deprecation windows.
- Class: process
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: The obligation is review-enforced; the repository supplies its declaration in the committed agent instructions from which every change is directed.
- Methods: contract
- Assumptions: Human and agent reviewers enforce the clean-break policy on each change; the evidence establishes only that the policy is declared.
- Limitation: The obligation is time-boxed to the pre-launch period and its evidence establishes only that the clean-break policy is declared in the committed agent instructions; it cannot observe whether an individual change honored the policy. Retires when: Public launch of AXM, when backward compatibility returns to scope and this obligation is retired or superseded by the launch compatibility policy in the same change.
- Source: [`scripts/pre-launch-changes-stay-coherent.spec.ts`](../scripts/pre-launch-changes-stay-coherent.spec.ts)

##### Repository-authored content and history reference no private coordination context

- Requirement: `system/process/public-artifacts-protect-private-context`
- Owner: `axm`
- Statement: Repository-authored tracked text content and new commit messages in the public AXM repository shall not reference the private work tracker or the private platform repository, so public artifacts carry no private coordination context.
- Class: process
- Role: supporting
- Product goals: `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: Only the tracked file set and commit graph reported by git can show whether public artifacts reference private context.
- Methods: contract
- Assumptions: Installed extension content under agent_extensions/ is published extension content that AXM manages and the Registry governs, not a repository-authored artifact; the obligation and its scan cover repository-authored content only.
- Source: [`scripts/public-artifacts-protect-private-context.spec.ts`](../scripts/public-artifacts-protect-private-context.spec.ts)

##### Release preparation produces an exact reviewable candidate

- Requirement: `system/process/release-preparation-produces-reviewable-candidate`
- Owner: `axm`
- Statement: An explicitly dispatched GitHub Actions preparation shall bind an exact current main revision, generate all version-derived release content and validate the candidate without contacting a private service, and open a reviewable candidate pull request on a branch specific to that source revision and release tag whose exact commit receives Required CI without applying a publication.
- Class: process
- Role: supporting
- Product goals: `dependable-change-process`, `trustworthy-distribution`
- Boundary: repository; selection: per-change
- Boundary rationale: The committed preparation workflow, source resolver, candidate orchestration, and approved PR workflow declare the ordering, provenance, and verification path without requiring a developer checkout.
- Methods: example, contract
- Derived from: `system/process/release-preparation-validates-production-gates`
- Supersedes: `system/process/release-preparation-validates-production-gates`
- Assumptions: Repository Actions policy permits the preparation job's contents and pull-request permissions, and a release maintainer can approve the prepared PR workflow.
- Bound evidence: `test: axm:test (scripts/release-preparation-produces-reviewable-candidate.spec.ts)` — Checks explicit preparation dispatch, exact-source and stale-main guards, private-service independence, version-derived skill and CLI-reference generation order, reviewable pull-request creation, and the declared PR verification path for the candidate commit.
- Bound evidence: `test: axm:test (scripts/repository-task-interface.test.ts)` — Checks that local release-preparation orchestration has no root alias and that source resolution and candidate generation are fresh internal targets owned by the Actions workflow.
- Source: [`scripts/release-preparation-produces-reviewable-candidate.spec.ts`](../scripts/release-preparation-produces-reviewable-candidate.spec.ts)

##### One automated workflow publishes releases

- Requirement: `system/process/releases-publish-through-canonical-workflow`
- Owner: `axm`
- Statement: Release artifacts shall be published only by the canonical publish.yml workflow, automatically after a successful dispatched release-verification CI run for the exact merged revision or through its explicit recovery, current-main preview, and exact branch-preview modes, and no other workflow shall publish release artifacts.
- Class: process
- Role: supporting
- Product goals: `dependable-change-process`, `trustworthy-distribution`
- Boundary: repository; selection: per-change
- Boundary rationale: Only the committed workflow files show which workflow publishes releases, what triggers it, and that no other workflow does.
- Methods: contract
- Assumptions: Publishing credentials are available only to the canonical workflow, so no manual or external path can publish release artifacts.
- Source: [`scripts/releases-publish-through-canonical-workflow.spec.ts`](../scripts/releases-publish-through-canonical-workflow.spec.ts)

### Goal: extension-adoption

People and agents can find, install, update, and remove reusable extensions across coding agents through dependable product surfaces.

#### Functional

##### Well-known discovery distinguishes artifact digests from legacy file lists

- Requirement: `extensions/discovery/well-known-index-formats`
- Owner: `workspace-kernel`
- Statement: AXM shall try /.well-known/agent-skills/index.json first for bare origins with fallback to /.well-known/skills/index.json only on HTTP 404, honor explicit locators and entry selections, resolve v0.2 single artifacts with required SHA-256 digests relative to the final index URL, ignore unknown fields and unsupported v0.2 entry types, accept v0.1 inventories without inventing digests, and reject unknown schemas, unsafe paths, duplicate names and over-budget indexes before reading payloads.
- Class: functional
- Role: supporting
- Product goals: `extension-adoption`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/sources/well-known-index-formats.spec.ts`](../packages/core/workspace-kernel/src/sources/well-known-index-formats.spec.ts)

#### Quality

##### Instruction discovery reads each directory once and probes only links

- Requirement: `workspace/instructions/discovery-cost-follows-directory-count`
- Owner: `workspace-kernel`
- Statement: Instruction discovery shall list each directory it reads once, shall decide from that listing alone which of its entries are files and which are directories, and shall make one further filesystem call only for an entry the listing reports as a link or cannot type.
- Class: quality (performance)
- Role: supporting
- Product goals: `extension-adoption`, `platform-reach`
- Boundary: platform; selection: per-change
- Boundary rationale: Only a real directory tree reports the entry types, directory links and nested working trees whose filesystem calls this obligation counts.
- Methods: example
- Limitation: This evidence observes a host whose listings type every entry and report only real links as links; it does not observe a platform whose listings leave entries untyped or report directories as links, as Windows does for any reparse point. Retires when: A supported platform whose directory listings leave entries untyped or report directories as links is covered by its own evidence.
- Source: [`packages/core/workspace-kernel/src/projection/instructions/discovery-cost-follows-directory-count.spec.ts`](../packages/core/workspace-kernel/src/projection/instructions/discovery-cost-follows-directory-count.spec.ts)

### Goal: machine-automation

Machine consumers can drive AgentXM surfaces non-interactively with complete, schema-backed results separated from diagnostics.

#### Quality

##### Credential updates preserve committed sessions

- Requirement: `cli/auth/persistence-preserves-committed-credentials`
- Owner: `registry-access`
- Statement: When saving or clearing a Registry session, AXM shall preserve other Registries' committed credentials, including concurrent updates, shall leave the last committed file intact if replacement fails or is interrupted before commit, and shall refuse to overwrite credential storage it cannot read or decode.
- Class: quality (reliability)
- Role: supporting
- Product goals: `machine-automation`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Independent live credential stores share a real temporary home; filesystem fault injection and interruption establish preservation at the persistence boundary.
- Methods: example
- Assumptions: The local filesystem provides atomic same-filesystem rename.
- Source: [`packages/supporting/registry-access/src/credentials/persistence-preserves-committed-credentials.spec.ts`](../packages/supporting/registry-access/src/credentials/persistence-preserves-committed-credentials.spec.ts)

### Goal: platform-reach

AXM works on every supported operating system, runtime, shell, and filesystem.

#### Functional

##### Mac installations share native credentials and respect access failures

- Requirement: `cli/credentials/native-keychain-packaging`
- Owner: `registry-access`
- Statement: Supported Mac installations shall share credentials across copies of the same executable through the OS keychain, allow restricted-file recovery for a missing item or unavailable module, and stop with a sanitized error on native access failure without choosing or overwriting another credential.
- Class: functional
- Role: supporting
- Product goals: `platform-reach`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: The adapter examples use a real restricted credential file and an injected native entry loader; binary-bound examples exercise the packaged native addon against a disposable macOS keychain.
- Methods: example
- Derived from: `packages/supporting/registry-access/src/credentials/credential-store.ts`
- Additional evidence: binary via [`apps/cli-e2e/src/binary-keychain.e2e.test.ts`](../apps/cli-e2e/src/binary-keychain.e2e.test.ts) — Runs the selected Darwin artifact outside the repository with synthetic Registry credentials and a disposable default keychain, verifies persistence across processes without fallback, and restores the previous keychain settings.
- Source: [`packages/supporting/registry-access/src/credentials/credential-store-native.spec.ts`](../packages/supporting/registry-access/src/credentials/credential-store-native.spec.ts)

#### Quality

##### Every supported platform and shell receives release-blocking verification

- Requirement: `system/compatibility/supported-platform-matrix`
- Owner: `axm`
- Statement: Every supported operating system and architecture shall receive release-blocking verification of the compiled binary, every supported installer shell shall receive release-blocking verification of the installed product, and Windows workspace behavior shall be verified on a real Windows runner.
- Class: quality (compatibility)
- Role: supporting
- Product goals: `platform-reach`
- Boundary: repository; selection: platform-matrix
- Boundary rationale: The committed ci.yml and publish.yml workflow files are read only as a coverage check showing which supported platforms, shells, and runners the bound matrix jobs cover; the compatibility evidence itself comes from the binary, platform, and installed executions those jobs run on each platform.
- Methods: contract
- Derived from: `system/installability/product-installs-through-supported-channels`
- Assumptions: A job named in the workflow files blocks its merge or release rather than running as an advisory check.
- Bound evidence: `ci: binary-smoke` — Runs the compiled-binary smoke execution on every supported operating system and architecture for each canonical release commit, producing the exact binaries that release attaches.
- Bound evidence: `ci: windows-workspace` — Runs affected Windows workspace checks for pull requests and merge groups, and full lifecycle checks for canonical release commits plus scheduled or manual assurance, on a real Windows runner.
- Bound evidence: `publish: install-verify` — Runs the installer verification execution against the real release assets on every supported installer shell before the release workflow completes.
- Additional evidence: binary via [`apps/cli-e2e/src/binary-smoke.e2e.test.ts`](../apps/cli-e2e/src/binary-smoke.e2e.test.ts) — Executes the compiled platform binary, proving startup flag equivalence on help and failed dispatch, and native Skill lifecycle on the selected filesystem, including case aliases, canonical-byte preservation, user-owned directory routing, remaining consumers, and the zero-agent shared policy.
- Additional evidence: installed via [`apps/cli-e2e/src/install-verification.e2e.test.ts`](../apps/cli-e2e/src/install-verification.e2e.test.ts) — Runs the installer scripts on the selected shell against a controlled layout or, when explicitly selected, the production distribution with latest and exact version selection. Checks checksum-specific rejection, custom destination placement, executable PATH and absolute-path guidance, and a working installed product. Profile and prior-binary preservation remain observations beyond the installation owner's current meaning.
- Additional evidence: platform via [`apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts`](../apps/cli-e2e/src/windows/workspace-mutation.windows.e2e.test.ts) — Exercises workspace mutation semantics on a real Windows filesystem, where path, symlink, and lock behavior differ from POSIX.
- Source: [`scripts/supported-platform-matrix.spec.ts`](../scripts/supported-platform-matrix.spec.ts)

##### Native path inspection avoids unrelated ancestor entries

- Requirement: `workspace/locations/resolution-cost-follows-path-depth`
- Owner: `workspace-kernel`
- Statement: When the selected filesystem provides authoritative canonical spelling, AXM shall resolve native paths without enumerating unrelated ancestor entries, bound repeated root resolutions to one per container identity capture, and obtain fresh observations on the next capture or admission.
- Class: quality (performance)
- Role: supporting
- Product goals: `platform-reach`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/core/workspace-kernel/src/locations/resolution-cost-follows-path-depth.spec.ts`](../packages/core/workspace-kernel/src/locations/resolution-cost-follows-path-depth.spec.ts)

### Goal: safe-repetition

Every operation is safe to repeat and safe to interrupt: reruns are no-ops, failures roll back their closure, and surviving authority converges.

#### Functional

##### A workspace transition never waits for remote package bytes

- Requirement: `cli/acquires-content-before-workspace-transition`
- Owner: `cli-e2e`
- Statement: For an install or configured sync, AXM shall acquire remote package content before holding the workspace transition, so no Registry archive or Git fetch request occurs while that transition is held.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The real CLI process and controlled Registry and Git transports make each remote request and the on-disk workspace lock observable at the same instant.
- Methods: example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`apps/cli-e2e/src/acquires-content-before-workspace-transition.spec.ts`](../apps/cli-e2e/src/acquires-content-before-workspace-transition.spec.ts)

##### Configured packs share one member index read and materialization

- Requirement: `cli/shared-pack-member-index-is-coalesced`
- Owner: `cli-e2e`
- Statement: When two configured Packs depend on the same Registry member and require resolution, AXM shall resolve both Pack indexes in one batch, read the shared member's metadata once during planning, retain both Packs' constraints, and acquire the selected member archive once for the workspace transition; a repeated sync shall reuse their satisfying accepted choices without resolving them again.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The real CLI process and controlled HTTP Registry hold one Pack metadata item while observing the other Pack in the same batch and counting shared member metadata and archive requests.
- Methods: example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`apps/cli-e2e/src/shared-pack-index-is-coalesced.spec.ts`](../apps/cli-e2e/src/shared-pack-index-is-coalesced.spec.ts)

##### Source acquisitions share an operation scratch limit

- Requirement: `registry-client/operation-scratch-is-bounded`
- Owner: `workspace-kernel`
- Statement: AXM shall reserve finite scratch capacity before source acquisition, wait when unsettled reservations can release capacity, refuse retained over-capacity work with a typed resource failure, release unused capacity after measuring the acquired tree, and release retained capacity when its resource scope closes.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Controlled child scopes and small capacities make admission, refinement, refusal, and release observable without allocating large files.
- Methods: boundary-value, example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/acquisition/operation-scratch-is-bounded.spec.ts`](../packages/core/workspace-kernel/src/acquisition/operation-scratch-is-bounded.spec.ts)

##### External execution changes require deliberate acceptance

- Requirement: `workspace/acknowledge-external-execution`
- Owner: `workspace-kernel`
- Statement: AXM shall require interactive acceptance or the invocation-scoped execution-change acknowledgment before applying a candidate that exposes new or changed external Hook or MCP execution, without letting generic preapproval, other overrides, or that acknowledgment bypass independent publisher consent or candidate freshness.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The production candidate and transaction pipeline uses a temporary workspace and controlled confirmation port; this suite establishes acknowledgment and freshness enforcement, not kind-specific exposure classification.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/hooks-outcomes.e2e.test.ts`](../apps/cli-e2e/src/hooks-outcomes.e2e.test.ts) — The compiled CLI renders source-derived Hook changes, refuses unattended first exposure and missing-registration restoration without the dedicated acknowledgment, and applies the same transitions with it.
- Source: [`packages/core/workspace-kernel/src/planning/plan/acknowledges-execution-exposure.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/acknowledges-execution-exposure.spec.ts)

##### Verified source content stays scoped across delayed confirmation

- Requirement: `workspace/acquired-content-survives-confirmation`
- Owner: `workspace-kernel`
- Statement: For an apply candidate requiring confirmation, AXM shall acquire its selected source content before prompting, retain that exact content while confirmation is pending, and release the temporary source tree on refusal without applying or reacquiring it.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: A controlled source provider and delayed confirmation port expose the temporary tree's lifetime, acquisition count, and absence of workspace mutation.
- Methods: example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/planning/plan/acquired-content-survives-confirmation.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/acquired-content-survives-confirmation.spec.ts)

##### Acquired source trees are measured before retention

- Requirement: `workspace/acquired-tree-is-bounded`
- Owner: `workspace-kernel`
- Statement: AXM shall measure the bytes and entries of an acquired source tree before retaining it for apply and refuse content that exceeds either finite limit.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: A temporary source tree makes byte and entry admission observable before a staged source can be retained.
- Methods: boundary-value, example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/acquisition/acquired-tree-is-bounded.spec.ts`](../packages/core/workspace-kernel/src/acquisition/acquired-tree-is-bounded.spec.ts)

##### One candidate has a finite source acquisition queue

- Requirement: `workspace/acquisition-queue-is-bounded`
- Owner: `workspace-kernel`
- Statement: AXM shall deduplicate external source acquisitions and refuse a candidate whose distinct acquisition count exceeds a finite operation limit before fetching content or taking the workspace transition.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: A synthetic candidate's source refs make deduplication, the admitted queue length, and early refusal directly observable without network or workspace effects.
- Methods: boundary-value, example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/acquisition/acquisition-queue-is-bounded.spec.ts`](../packages/core/workspace-kernel/src/acquisition/acquisition-queue-is-bounded.spec.ts)

##### A source on another filesystem publishes through sibling staging

- Requirement: `workspace/cross-filesystem-source-publishes`
- Owner: `workspace-kernel`
- Statement: AXM shall copy a verified source tree from a different filesystem into canonical sibling staging before publishing it, so cross-filesystem rename restrictions cannot leave a partial canonical package.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: process; selection: per-change
- Boundary rationale: Separate tmpfs and ordinary temporary directories expose real cross-filesystem rename constraints while the canonical staging and backup paths remain inspectable.
- Methods: example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/acquisition/cross-filesystem-source-publishes.spec.ts`](../packages/core/workspace-kernel/src/acquisition/cross-filesystem-source-publishes.spec.ts)

##### Disk exhaustion during staging preserves the prior canonical package

- Requirement: `workspace/disk-exhaustion-preserves-canonical`
- Owner: `workspace-kernel`
- Statement: AXM shall preserve the prior complete canonical package and remove incomplete sibling staging when a disk-full write fails, so a later retry can publish the source successfully.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: A real temporary filesystem with one injected ENOSPC sink failure exposes the canonical, staging, backup, and retry outcomes without filling the host disk.
- Methods: fault-injection, example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/acquisition/disk-exhaustion-preserves-canonical.spec.ts`](../packages/core/workspace-kernel/src/acquisition/disk-exhaustion-preserves-canonical.spec.ts)

##### Extension directory copies have finite byte and entry limits

- Requirement: `workspace/extension-directory-copy-is-bounded`
- Owner: `workspace-kernel`
- Statement: AXM shall reject an extension directory that exceeds finite byte or entry limits before writing its target tree and stream admitted content with bounded filesystem work.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: A temporary source and destination make the copied bytes, entry count, typed refusal, and absence of target writes directly observable.
- Methods: boundary-value, example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/acquisition/extension-directory-copy-is-bounded.spec.ts`](../packages/core/workspace-kernel/src/acquisition/extension-directory-copy-is-bounded.spec.ts)

##### Active workspace authorities refuse overlapping physical mutation boundaries

- Requirement: `workspace/locations/authorities-refuse-overlapping-physical-boundaries`
- Owner: `workspace-kernel`
- Statement: Within a shared OS-principal coordination domain, AXM shall refuse a distinct active workspace authority before reading or mutating an overlapping physical boundary, including aliases and either parent/child admission order; retain exclusion through rollback; and allow unrelated boundaries to proceed independently.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: Independent Node processes hold the published transaction and shared-file write boundary while another authority attempts a physically overlapping or independent write.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/settlement/authorities-refuse-overlapping-physical-boundaries.spec.ts`](../packages/core/workspace-kernel/src/settlement/authorities-refuse-overlapping-physical-boundaries.spec.ts)

##### Settlement protects each physical boundary and preserves foreign changes

- Requirement: `workspace/locations/settlement-protects-physical-boundaries-once`
- Owner: `workspace-kernel`
- Statement: AXM shall restore a failed closure's physical preimages once, coalescing aliases and overlapping boundaries, only while each boundary still matches AXM's observed postimage, verifying file publications against the writer's intended whole bytes and pre-publication entry identity before recording them, and shall preserve divergent foreign state with recovery evidence.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Real temporary files and aliases expose duplicate snapshots and foreign changes during failure restoration.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/settlement/settlement-protects-physical-boundaries-once.spec.ts`](../packages/core/workspace-kernel/src/settlement/settlement-protects-physical-boundaries-once.spec.ts)

##### Shared pack members read metadata once while each constraint selects independently

- Requirement: `workspace/pack-member-index-is-shared-without-sharing-selection`
- Owner: `workspace-kernel`
- Statement: During one pack-planning phase, concurrent lookups for the same Registry member shall share one index read while preserving each pack's own version and release-age selection, and a failed read shall be retried rather than retained as a successful observation.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: A controlled Registry provider and blocked index lookup expose in-flight sharing and independent policy decisions under two incoming constraints.
- Methods: example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/sources/providers/registry/shared-pack-index-lookup.spec.ts`](../packages/core/workspace-kernel/src/sources/providers/registry/shared-pack-index-lookup.spec.ts)

##### Registry exposure requires current exact content eligibility

- Requirement: `workspace/recheck-registry-exposure`
- Owner: `workspace-kernel`
- Statement: AXM shall check current exact Registry publisher, integrity and content eligibility before acquiring or exposing Registry content, including retained contributors, repeat the check after confirmation and outside the transition lock after contention, reuse a verified extraction for the same exact authorized package in one operation, and refuse each affected semantic closure while preserving independent work and operations that acquire or expose no Registry content.
- Class: functional
- Role: supporting
- Product goals: `safe-repetition`, `workspace-intent-fidelity`
- Boundary: process; selection: per-change
- Boundary rationale: The real candidate pipeline, Registry client, filesystem cache and archive extraction execute over a temporary workspace and controlled HTTP port. A separate process holds the production transition lock during revocation or source mutation. Request ordering, lock ownership and closure outcomes are observed; deployed Registry policy and compiled CLI behavior remain separate evidence.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/warm-restore-admission.e2e.test.ts`](../apps/cli-e2e/src/warm-restore-admission.e2e.test.ts) — A compiled CLI restores ten exact identities from its real warm archive cache. The independent HTTP Registry journal records batch membership and every wire request; the controlled server does not establish deployed policy behavior.
- Source: [`packages/core/workspace-kernel/src/planning/plan/rechecks-registry-exposure.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/rechecks-registry-exposure.spec.ts)

#### Quality

##### Unchanged update avoids native observations

- Requirement: `cli/update/no-op-work-is-bounded`
- Owner: `workspace-features`
- Statement: For unchanged selections of any size, update and preview shall share one HTTP index read per source and reader in each resolution phase, acquire no source content except the reads required to compare HTTP sources without sufficient identity metadata, perform no installation, repair, native output inspection or instruction tree walk, and write no workspace state.
- Class: quality (performance)
- Role: supporting
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production planning, validation and settlement services run over a native temporary workspace installed from a file Registry; a recording filesystem beneath every service observes each write by path, and listings of a dedicated directory count physical walks independently of the instruction work observer.
- Methods: example
- Derived from: `cli/update/settles-current-entries-before-apply`
- Open questions: If maintainers retain the absolute ban on source content reads for unchanged selections, how should update report that currency cannot be established for an HTTP source without identity metadata?
- Limitation: The transition lock still writes its holder file, so the evidence counts writes by the paths the statement names rather than every write call. Retires when: Taking the workspace lock no longer writes a file.
- Source: [`packages/core/workspace-features/src/lifecycle/update/no-op-work-is-bounded.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/no-op-work-is-bounded.spec.ts)

##### Update reads each Registry identity's selection metadata once

- Requirement: `cli/update/reads-registry-metadata-once`
- Owner: `workspace-features`
- Statement: While planning an update, AXM shall read each identity's Registry metadata for selection once, including an identity that a direct declaration and a Pack both select and when a changed Pack membership makes AXM probe the workspace filesystem before it plans instruction projections.
- Class: quality (performance)
- Role: supporting
- Product goals: `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production planning, acquisition and settlement services run over a native temporary workspace installed from a file Registry; a recording filesystem beneath every service counts the reads of each published identity's metadata document, which a file Registry serves in place of a metadata request, and observes the probe AXM writes in the workspace.
- Methods: example
- Derived from: `cli/update/settles-current-entries-before-apply`, `cli/update/no-op-work-is-bounded`, `workspace/recheck-registry-exposure`
- Assumptions: Registry metadata describes the Registry, so the probe AXM writes and removes in the workspace to learn whether it can project instructions through symbolic links cannot change it; any other write still ends the metadata an operation holds.
- Limitation: A file Registry answers one identity per read and admits exact content by reading the same document, so the evidence counts reads per identity, where a second read of an instruction contributor is the exact admission that workspace/recheck-registry-exposure governs, and does not observe how an HTTP Registry groups identities into requests. Retires when: An owner-local HTTP Registry fixture records the metadata requests of a planned update.
- Source: [`packages/core/workspace-features/src/lifecycle/update/reads-registry-metadata-once.spec.ts`](../packages/core/workspace-features/src/lifecycle/update/reads-registry-metadata-once.spec.ts)

##### Local publication coordinates owners and releases cancelled waits

- Requirement: `registry/local-publication-coordinates-owners`
- Owner: `registry-client`
- Statement: AXM shall serialize publications to the same local Registry extension across independently created clients and processes, allow unrelated extensions to proceed, release a cancelled wait without modifying the current owner's lock or committed publication, and allow subsequent publication after the owner releases the lock. An aged live owner shall retain its lock; recovery and release shall preserve replacement owners and report operational storage failures.
- Class: quality (reliability)
- Role: supporting
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Independent public local Registry clients publish to native temporary storage. A controlled index-read boundary holds a real filesystem lock while another client is interrupted; byte readback and later publications establish ownership and recovery. Process evidence also delivers SIGINT to the CLI while it waits for a live owner's lock.
- Methods: example, contract
- Assumptions: The local filesystem provides atomic exclusive hard links within the Registry directory.; Publishers reporting the same hostname share one PID namespace and cooperate with the publication lock protocol; lock files are not concurrently replaced by external manual operations.
- Additional evidence: process via [`apps/cli-e2e/src/publication-lock-interruption.e2e.test.ts`](../apps/cli-e2e/src/publication-lock-interruption.e2e.test.ts) — A real CLI publisher waits on a native lock owned by the live test process. SIGINT must exit after cleaning only the waiting publisher's staged state, preserve the owner's bytes and existing publication, and permit a later invocation after release.
- Source: [`packages/supporting/registry-client/src/local-publication-coordinates-owners.spec.ts`](../packages/supporting/registry-client/src/local-publication-coordinates-owners.spec.ts)

##### Local Registry storage failures remain failures

- Requirement: `registry/local-storage-failures-remain-failures`
- Owner: `registry-client`
- Statement: AXM shall distinguish an absent local Registry entry from a failed existence or directory read, report an attributed operation failure for the latter instead of claiming absence or an empty catalog, and preserve existing publication files when index existence cannot be determined.
- Class: quality (reliability)
- Role: supporting
- Product goals: `safe-repetition`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Controlled FileSystem failures exercise the public local Registry client over temporary native files; byte and directory readback proves failed inspection preserves existing publications and releases the publication lock.
- Methods: example, contract
- Derived from: `cli/publish/preview-is-pure`
- Source: [`packages/supporting/registry-client/src/local-storage-failures.spec.ts`](../packages/supporting/registry-client/src/local-storage-failures.spec.ts)

### Goal: trustworthy-distribution

Publishing and acquiring extensions preserves integrity, provenance, and immutable accepted resolutions.

#### Functional

##### External archives retain package bytes, modes, and contained links

- Requirement: `extensions/acquisition/external-archives-retain-payloads`
- Owner: `workspace-kernel`
- Statement: AXM shall acquire ZIP, tar, and gzip-compressed tar payloads without rewriting content or executable modes, retain contained relative symbolic links, hold an operation extraction slot while extracting, refuse unsafe archive paths, ambiguous members, non-directory ancestors, escaping links, unsupported special entries, undecodable content, content that differs from its declared sizes, and content exceeding bounded acquisition limits, and leave the staging directory unwritten when refusing content or cancelled during decoding.
- Class: functional
- Role: supporting
- Product goals: `trustworthy-distribution`, `extension-adoption`
- Boundary: platform; selection: per-change
- Boundary rationale: Real staging directories expose archive modes and link behavior.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/acquisition/external-archives-retain-payloads.spec.ts`](../packages/core/workspace-kernel/src/acquisition/external-archives-retain-payloads.spec.ts)

##### HTTP artifacts are bounded and verified against accepted bytes

- Requirement: `extensions/acquisition/http-artifacts-verify-content`
- Owner: `workspace-kernel`
- Statement: AXM shall download public artifacts over credential-free HTTPS with bounded, validated redirects, hold shared invocation and origin permits through each response disposal, validate all inventory paths before concurrent checks and replay, enforce finite body and aggregate limits while streaming, retain publisher order, and cancel outstanding transfers and discard incomplete content on failure, interruption or digest mismatch.
- Class: functional
- Role: supporting
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, boundary-value
- Source: [`packages/core/workspace-kernel/src/sources/http-artifacts-verify-content.spec.ts`](../packages/core/workspace-kernel/src/sources/http-artifacts-verify-content.spec.ts)

##### Archive acquisition refuses content that exceeds finite resource limits

- Requirement: `registry-client/archive-acquisition-is-bounded`
- Owner: `registry-client`
- Statement: AXM shall declare finite compressed-body, expanded-content, and entry-count limits for Registry archives, refuse a body that exceeds the compressed-body or operation-wide buffered-archive limit with a typed resource failure before writing the target package tree, and release a buffered-archive reservation or concurrent-extraction slot when its holder is cancelled.
- Class: functional
- Role: supporting
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Controlled archive bytes and a temporary filesystem make the admitted byte count, typed refusal, and absence of target writes directly observable.
- Methods: boundary-value, example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/supporting/registry-client/src/archive-acquisition-is-bounded.spec.ts`](../packages/supporting/registry-client/src/archive-acquisition-is-bounded.spec.ts)

##### Latest selects a complete immutable release

- Requirement: `system/distribution/latest-selects-complete-release`
- Owner: `axm`
- Statement: Production release publication shall expose a stable version as latest only after all required immutable artifacts and their source identity have been verified, preserve the prior selection on incomplete or conflicting publication, and prevent a retry or concurrent publisher from overwriting a newer selection.
- Class: functional
- Role: supporting
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Assumptions: The object store enforces conditional writes and returns strongly consistent object reads; exact CI artifacts pass the canonical release asset validator before distribution.
- Source: [`scripts/release-distribution.spec.ts`](../scripts/release-distribution.spec.ts)

##### Lockfile snapshots name immutable objects and canonical archive digests

- Requirement: `workspace/lockfile/requires-immutable-identifiers`
- Owner: `workspace-kernel`
- Statement: AXM shall accept Git snapshot identifiers only as full lowercase SHA-1 or SHA-256 object IDs of matching widths and Registry archive integrity only as one canonical SHA-512 SRI token encoding 64 bytes. These constraints shall apply to reading and writing accepted resolutions; mutable Git intent remains a separate binding spec.
- Class: functional
- Role: supporting
- Product goals: `trustworthy-distribution`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/lockfile/requires-immutable-identifiers.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/requires-immutable-identifiers.spec.ts)

#### Quality

##### Acquired package copies preserve contained links and supporting content

- Requirement: `extensions/acquisition/retains-contained-payload-links`
- Owner: `workspace-kernel`
- Statement: When copying an acquired package, AXM shall preserve file bytes, executable permissions, relative layout, empty directories, supporting files, and relocatable links contained within the package, and shall refuse escaping links before writing the destination.
- Class: quality (integrity)
- Role: supporting
- Product goals: `trustworthy-distribution`, `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: Native file modes and symbolic links establish payload fidelity and containment during a real copy.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/acquisition/retains-contained-payload-links.spec.ts`](../packages/core/workspace-kernel/src/acquisition/retains-contained-payload-links.spec.ts)

#### Constraints

##### Upgrade establishes ownership before release selection

- Requirement: `cli/upgrade/ownership-precedes-release-selection`
- Owner: `cli-maintenance`
- Statement: Upgrade shall identify the installation owner before performing canonical release selection so unresolved ownership fails without an unnecessary release-authority request and every later availability and mutation decision is installer-specific, leaving project pins and temporary installs untouched.
- Class: constraint
- Role: supporting
- Product goals: `trustworthy-distribution`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/ownership-precedes-release-selection.spec.ts`](../packages/supporting/cli-maintenance/src/self-update/adapters/native/upgrade/ownership-precedes-release-selection.spec.ts)

#### Process

##### The npm package ships the repository README for its source revision

- Requirement: `system/distribution/cli-readme-matches-source`
- Owner: `axm`
- Statement: Every stable and preview axm.sh tarball shall contain exactly one regular package/README.md file byte-for-byte identical to the root README.md of its source commit.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`
- Boundary: packed-artifact; selection: per-change
- Boundary rationale: The release validator checks real tarballs against an isolated Git history. The artifact gate checks the assembled package without publishing it.
- Methods: example
- Source: [`scripts/cli-readme-matches-source.spec.ts`](../scripts/cli-readme-matches-source.spec.ts)

##### Release cohort includes public site content

- Requirement: `system/process/release-cohort-includes-site-content`
- Owner: `axm`
- Statement: Each stable release shall publish the three native installers and setup.md guide, the generated agent catalog and CLI reference, and eleven generated JSON Schemas as immutable GitHub Release assets from the exact release commit, in addition to the five native binaries and their binaries-only SHA256SUMS manifest, and shall reject any undeclared release asset.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: The committed CI and publication workflows define the exact producer, artifact inventory, and immutable GitHub Release publication path.
- Methods: contract
- Assumptions: The generated agent catalog, CLI reference, schemas, native installers, and setup guide in the release commit are the content intended for that release.
- Source: [`scripts/release-cohort-includes-site-content.spec.ts`](../scripts/release-cohort-includes-site-content.spec.ts)

##### Release automation uses only public distribution boundaries

- Requirement: `system/process/release-path-uses-only-public-hosts-and-credentials`
- Owner: `axm`
- Statement: AXM release preparation, production and publication shall distribute only through the declared public GitHub, npm, Homebrew and Cloudflare R2 distribution hosts with their publication credentials. Optional independently configured task caches may supply deterministic prerequisites using read-only credentials confined to cache setup; disabling remote caching shall preserve the release task graph.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: The release workflows, their root task definitions and the transitively imported release scripts expose every committed host and repository-secret reference used by release automation.
- Methods: contract
- Assumptions: Provider-owned action implementations and package-manager behavior remain outside the repository source boundary.
- Bound evidence: `test: axm:test (scripts/release-path-uses-only-public-hosts-and-credentials.spec.ts)` — Discovers the committed release workflows and their transitive root-script graph, rejects host and repository-secret references outside explicit allowlists, and proves both rejection paths with a fixture workflow.
- Source: [`scripts/release-path-uses-only-public-hosts-and-credentials.spec.ts`](../scripts/release-path-uses-only-public-hosts-and-credentials.spec.ts)

##### Release previews preserve the canonical candidate

- Requirement: `system/process/release-preview-preserves-canonical-candidate`
- Owner: `axm`
- Statement: The explicitly dispatched bootstrap-prerelease mode of the canonical release workflow shall derive a deterministic preview version below the current stable cohort version so bootstrap publication cannot supersede that stable version.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `system/process/release-publication-preserves-newer-versions`
- Source: [`scripts/release-preview-version-preserves-candidate.spec.ts`](../scripts/release-preview-version-preserves-candidate.spec.ts)

##### Release publication preserves newer distribution versions

- Requirement: `system/process/release-publication-preserves-newer-versions`
- Owner: `axm`
- Statement: The canonical release workflow shall serialize publications across tags, retain pending runs when another run arrives and stop an older candidate as superseded when a newer npm latest or Homebrew formula version is observed, without moving those publications backward or attempting historical distribution repair.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.
- Methods: contract
- Bound evidence: `test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-homebrew.test.ts)` — Exercises older candidates before publication and at owner write boundaries plus equal-version formula conflicts.
- Source: [`scripts/release-publication-preserves-newer-versions.spec.ts`](../scripts/release-publication-preserves-newer-versions.spec.ts)

##### Release reruns reuse only identical published content

- Requirement: `system/process/release-publication-reuses-identical-content`
- Owner: `axm`
- Statement: A rerun of one release coordinate shall verify and reuse identical published content, publish missing outputs and reject conflicting bytes or failed existence queries without overwriting published outputs.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.
- Methods: contract
- Bound evidence: `test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-github-release-api.test.ts, scripts/release-homebrew.test.ts)` — Exercises absent and identical outputs, integrity conflicts, failed existence reads, and partial publication reruns.
- Source: [`scripts/release-publication-reuses-identical-content.spec.ts`](../scripts/release-publication-reuses-identical-content.spec.ts)

##### Release results distinguish distribution and verification state

- Requirement: `system/process/release-workflow-reports-publication-state`
- Owner: `axm`
- Statement: The canonical release workflow shall report the exact candidate and every publication and verification result, distinguishing completed releases, incomplete attempts and superseded candidates.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: Canonical publication adapters and bound failure-injection tooling provide evidence without publishing a real release.
- Methods: contract
- Bound evidence: `test: axm:test (scripts/release-publication.test.ts, scripts/release-npm-publication.test.ts, scripts/release-homebrew.test.ts)` — Exercises publication boundary outcomes, bounded readback after ambiguous owner responses, and no repeated conditional mutation.
- Source: [`scripts/release-workflow-reports-publication-state.spec.ts`](../scripts/release-workflow-reports-publication-state.spec.ts)

##### Stable CLI verifies clean package-manager installs

- Requirement: `system/process/stable-cli-verifies-clean-package-installs`
- Owner: `axm`
- Statement: A stable CLI release shall verify that clean global npm, pnpm and Yarn Classic installations, plus a pnpm project pin and temporary npx install on a Mac, run the verified executable and report the exact release version before claiming completion.
- Class: process
- Role: supporting
- Product goals: `trustworthy-distribution`, `dependable-change-process`
- Boundary: repository; selection: per-change
- Boundary rationale: The canonical publication workflow owns clean-install verification and its completion gate.
- Methods: contract
- Source: [`scripts/stable-cli-verifies-clean-package-installs.spec.ts`](../scripts/stable-cli-verifies-clean-package-installs.spec.ts)

### Goal: workspace-intent-fidelity

Workspace state always reflects explicitly expressed intent, authority, and ownership — never inference, accident, or unauthorized adoption.

#### Functional

##### Competing native MCP declarations remain visible and untouched

- Requirement: `cli/mcps/native-precedence-is-visible`
- Owner: `workspace-kernel`
- Statement: AXM shall refuse to project beneath an observed higher-priority native declaration or an ambiguous competing reader, identify the effective winner where known, and preserve the competing file.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: platform; selection: per-change
- Boundary rationale: Real native files exercise the shared target planner without launching a host.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/agent-adapters/mcps/native-precedence-is-visible.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/mcps/native-precedence-is-visible.spec.ts)

##### Acquired Pack content must match its selected dependency declaration

- Requirement: `packs/acquired-manifest-matches-selected-declaration`
- Owner: `extension-kinds`
- Statement: Before publishing acquired Pack content, AXM shall decode its staged manifest and require its owner, name, version, and dependencies to match the selected declaration, preserving existing canonical content when validation fails.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: platform; selection: per-change
- Boundary rationale: Temporary fetched and canonical directories establish that invalid acquired bytes never replace the existing canonical package and that valid bytes produce the complete accepted declaration.
- Methods: decision-table, example
- Derived from: `workspace/desired-state/uncertainty-never-proves-absence`
- Source: [`packages/core/extension-kinds/src/packs/acquired-manifest-matches-selected-declaration.spec.ts`](../packages/core/extension-kinds/src/packs/acquired-manifest-matches-selected-declaration.spec.ts)

##### Withdrawing newly introduced settings intent restores its exact baseline

- Requirement: `settings-contract/withdraws-new-settings-entries-exactly`
- Owner: `workspace-kernel`
- Statement: When precisely a newly introduced settings declaration is withdrawn without intervening intent or file-identity changes, AXM shall restore the prior bytes and preserve preexisting empty maps. Explicit adoption and activation shall not establish this restoration authority; stale or missing proof shall never remove unrelated content.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Atomic file publication and independent receipt reads expose original bytes and container identities.
- Methods: example, decision-table
- Derived from: `settings-contract/saving-settings-preserves-authored-formatting`
- Additional evidence: process via [`apps/cli-e2e/src/native-round-trip.e2e.test.ts`](../apps/cli-e2e/src/native-round-trip.e2e.test.ts) — Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/settings/withdraws-new-settings-entries-exactly.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/settings/withdraws-new-settings-entries-exactly.spec.ts)

##### External skill metadata describes content without gating acquisition

- Requirement: `skills/acquisition/external-metadata-is-descriptive`
- Owner: `extension-content`
- Statement: When reading externally distributed SKILL.md content, AXM shall extract available display metadata without rejecting additional fields, nonstandard names or metadata values, and shall leave unavailable metadata absent without altering the source content or applying authoring conformance checks.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`
- Boundary: memory; selection: per-change
- Methods: example
- Source: [`packages/core/extension-content/src/content/external-metadata-is-descriptive.spec.ts`](../packages/core/extension-content/src/content/external-metadata-is-descriptive.spec.ts)

##### Every apply has a selected-content boundary

- Requirement: `workspace/apply-provides-acquisition-boundary`
- Owner: `workspace-kernel`
- Statement: For every apply candidate, AXM shall provide an acquired-content context during the workspace transition, including candidates with no acquisition refs, so source-fetch adapters can refuse undeclared remote retrieval under the lock.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`
- Boundary: platform; selection: per-change
- Boundary rationale: The real plan executor and transaction scope expose the acquired-content context seen by a closure whose plan names no external acquisitions.
- Methods: example
- Derived from: `docs/architecture/workspace/execution.md`
- Source: [`packages/core/workspace-kernel/src/planning/plan/apply-provides-acquisition-boundary.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/apply-provides-acquisition-boundary.spec.ts)

##### One effective constraint decides the version of every desired extension

- Requirement: `workspace/desired-state/effective-constraint-has-one-owner`
- Owner: `workspace-kernel`
- Statement: The desired state shall give each desired extension one effective constraint that intersects its direct declaration with the range of every Pack that requires it and names every contributor, shall judge a Registry version that no contributor constrains exactly as `*` judges it, and when no version satisfies that intersection it shall report one conflict naming every contributor rather than letting any contributor's range win.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `docs/architecture/workspace/invariants.md`
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/effective-constraint-has-one-owner.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/effective-constraint-has-one-owner.spec.ts)

##### Equivalent declarations evaluate to one desired state

- Requirement: `workspace/desired-state/evaluation-is-deterministic`
- Owner: `workspace-kernel`
- Statement: For equivalent settings, Registry bindings, accepted resolutions, and Pack documents, desired-state evaluation shall settle the same nodes, closures, problems, membership knowledge, and semantic identity regardless of the order declarations are enumerated in, and a difference confined to diagnostic wording shall not change that identity.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example
- Derived from: `cli/sync/no-op-convergence-validates-current-observation`, `workspace/desired-state/effective-constraint-has-one-owner`
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/evaluation-is-deterministic.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/evaluation-is-deterministic.spec.ts)

##### Unknown Pack membership never proves an extension absent

- Requirement: `workspace/desired-state/uncertainty-never-proves-absence`
- Owner: `workspace-kernel`
- Statement: When a configured authored Pack's document is absent, unreadable, malformed, or schema-invalid, or an acquired Pack has no matching accepted resolution, the desired state shall record that Pack's membership or routes as unresolved with its distinct reason and shall answer every question about the absence of an extension that Pack could route, including whether an accepted row is reached, as unknown rather than not reached, naming only the Packs that could route it, while an acquired Pack's matching accepted dependency declaration remains authoritative regardless of installed content, and a valid empty declaration, disabled Pack, identity collision, and constraint conflict shall each prove exactly what they declare.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `actionable-diagnostics`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Derived from: `workspace-inventory/leftover-follows-desired-state-reachability`, `workspace/desired-state/effective-constraint-has-one-owner`, `cli/pack-member-configuration-does-not-create-acquisition-intent`
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/uncertainty-never-proves-absence.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/uncertainty-never-proves-absence.spec.ts)

##### Native Hook declarations select canonical script registrations

- Requirement: `workspace/hooks/native-writes-preserve-scoped-authority`
- Owner: `workspace-kernel`
- Statement: AXM shall replace only command registrations whose parsed runtime script belongs to the declared canonical Hook package in the selected scope, shall preserve unrelated registrations and their ordering and untouched bytes, and shall refuse escaping aliases, overlapping declarations, or a whole-file grammar conflict before writing native configuration.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Real temporary files and aliases distinguish physical native writes from lexical declarations.
- Methods: example, decision-table
- Derived from: `cli/install/preserves-unrelated-and-unowned-state`
- Source: [`packages/core/workspace-kernel/src/projection/hooks/native-hook-writes-preserve-authority.spec.ts`](../packages/core/workspace-kernel/src/projection/hooks/native-hook-writes-preserve-authority.spec.ts)

##### Native Hook changes preserve existing instruction routing state

- Requirement: `workspace/instructions/native-only-hooks-preserve-routing`
- Owner: `workspace-kernel`
- Statement: A Hook transition shall preserve absent and preexisting instruction aliases; shared Rule and Knowledge instruction content changes shall reconcile their dependent aliases.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real authored files and links establish whether projection application changes unrelated routing state.
- Methods: decision-table
- Source: [`packages/core/workspace-kernel/src/projection/instructions/native-only-hooks-preserve-instruction-routing.spec.ts`](../packages/core/workspace-kernel/src/projection/instructions/native-only-hooks-preserve-instruction-routing.spec.ts)

##### New instruction routing leaves bounded removable scaffolding

- Requirement: `workspace/instructions/withdraws-new-containers-exactly`
- Owner: `workspace-kernel`
- Statement: Withdrawing a newly introduced instruction route shall restore the authored ignore-file baseline and remove only continuously proven empty native directories, preserving foreign additions and preexisting directories.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real entry identities distinguish introduced containers from recreated or preexisting directories.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/projection/instructions/withdraws-new-instruction-containers-exactly.spec.ts`](../packages/core/workspace-kernel/src/projection/instructions/withdraws-new-instruction-containers-exactly.spec.ts)

##### Explicit captured user roots grant bounded physical native authority

- Requirement: `workspace/locations/captured-external-native-roots`
- Owner: `workspace-kernel`
- Statement: A documented user native root captured outside the home directory shall permit its bounded native mutations and exact eligible withdrawal, while root retargeting, independent workspace claims, undeclared siblings, and missing ancestors beyond that root shall be refused; foreign entries and rollback identities shall be preserved.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real directories, aliases, and admitted transactions distinguish root selection from arbitrary filesystem authority.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/projection/captured-external-native-roots.spec.ts`](../packages/core/workspace-kernel/src/projection/captured-external-native-roots.spec.ts)

##### Container cleanup receipts require continuing identity and bounded syntax evidence

- Requirement: `workspace/locations/container-receipts-require-continuous-identity`
- Owner: `workspace-kernel`
- Statement: AXM shall use a container receipt for cleanup only while its workspace, parents, entry, and aliases retain the captured identities, and shall store structural inverses without unrelated config content and apply them only to the matching postimage.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Temporary files expose real replacement identities and receipt store behavior; digest witnesses exercise exact byte inverses.
- Methods: example
- Additional evidence: process via [`apps/cli-e2e/src/native-round-trip.e2e.test.ts`](../apps/cli-e2e/src/native-round-trip.e2e.test.ts) — Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.
- Source: [`packages/core/workspace-kernel/src/locations/container-receipts-require-continuous-identity.spec.ts`](../packages/core/workspace-kernel/src/locations/container-receipts-require-continuous-identity.spec.ts)

##### Physical location identity distinguishes an entry from its referent

- Requirement: `workspace/locations/identity-distinguishes-entry-and-referent`
- Owner: `workspace-kernel`
- Statement: AXM shall coalesce aliases of one native entry while preserving distinct leaf links, attribute listings to the directory the native filesystem reads, recognize a linked axm.json as a foreign workspace marker only while its target exists, refuse physical escapes and conflicting workspace authorities before mutation, and prohibit overlapping source and output trees.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real temporary directories and links establish entry identity, containment, and independent workspace boundaries.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/locations/identity-distinguishes-entry-and-referent.spec.ts`](../packages/core/workspace-kernel/src/locations/identity-distinguishes-entry-and-referent.spec.ts)

##### Native insertion receipts preserve exact baselines and expire on foreign changes

- Requirement: `workspace/locations/native-insertions-retire-only-proven-containers`
- Owner: `workspace-kernel`
- Statement: AXM shall distinguish an absent native container from a preexisting empty one, restore eligible insertion baselines only under continuous identity and digest proof, and retire only proven created containers and empty unchanged ancestors.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real native files and replacement identities exercise the live authority and persisted receipts.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/projection/native-insertions-retire-only-proven-containers.spec.ts`](../packages/core/workspace-kernel/src/projection/native-insertions-retire-only-proven-containers.spec.ts)

##### Native artifact cleanup retires only proven empty created parents

- Requirement: `workspace/locations/withdraws-native-artifact-parents`
- Owner: `workspace-kernel`
- Statement: When desired-state or membership reconciliation withdraws an owned Skill or Subagent artifact, AXM shall retire its proven empty created ancestors while preserving preexisting directories and foreign children.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real links, directories and persisted receipts distinguish exact created-container withdrawal from unowned ancestor deletion.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/reconciliation/withdraws-native-artifact-parents.spec.ts`](../packages/core/workspace-kernel/src/reconciliation/withdraws-native-artifact-parents.spec.ts)

##### Lockfile writes preserve tool-owned TOML values and their kinds

- Requirement: `workspace/lockfile/preserves-tool-values`
- Owner: `workspace-kernel`
- Statement: Every successful AXM lockfile write shall preserve the latest tool namespaces, scalar kinds, signed 64-bit integer values, binary64 float values including negative zero, temporal kinds and fractional precision, keys, empty containers, and array order. Invalid or unrepresentable prior tool values shall fail before replacement, never authorize dropping tool data. Tool values shall not influence accepted resolution. Replacing an unchanged accepted-resolution document shall preserve its authored bytes and file identity without rewriting it.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Actual locked filesystem writes establish preservation and refusal without replacement.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts`](../apps/cli-e2e/src/workspace-lockfile-rejections.e2e.test.ts) — Proves the shipped command wiring emits exit 9 and one structured error document, refuses a newer axm.lock with upgrade guidance without changing project bytes, and preserves typed tool values through an install while rejecting an unrepresentable value without overwriting prior bytes.
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/lockfile/preserves-tool-values.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/preserves-tool-values.spec.ts)

##### The lockfile records projection generation currency per unit

- Requirement: `workspace/lockfile/records-projection-currency`
- Owner: `workspace-kernel`
- Statement: AXM shall record, per projection kind, one contract number and one row per projection unit keyed by its scope-relative path, holding the input-only generation digest and the digest of the bytes AXM last wrote. Unit keys shall be written sorted and absolute or escaping keys shall be rejected. A contract change shall make every unrecorded-by-this-write unit of that kind stale by removing its generation while keeping its written-bytes digest, under staging and concurrent merging alike. Rows shall be staged only inside an accepted-resolution batch, and introducing then withdrawing a row shall restore the prior lockfile bytes exactly.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Row staging, snapshot merging and exact restoration are observable only through lockfile bytes and the accepted-resolution writer.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/lockfile/records-projection-currency.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/records-projection-currency.spec.ts)

##### Accepted lockfile declarations cannot disappear through key collisions

- Requirement: `workspace/lockfile/refuses-ambiguous-declarations`
- Owner: `workspace-kernel`
- Statement: AXM shall reject duplicate dependency names within a retained Pack and invalid local binding names before normalization. Every accepted binding and projection unit shall remain an own entry through decoding and encoding, including valid names that coincide with JavaScript prototype properties.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `trustworthy-distribution`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/lockfile/refuses-ambiguous-declarations.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/refuses-ambiguous-declarations.spec.ts)

##### Withdrawing a newly reachable resolution restores its original lockfile bytes

- Requirement: `workspace/lockfile/withdraws-new-resolutions-exactly`
- Owner: `workspace-kernel`
- Statement: When one newly reachable extension's accepted resolution is precisely withdrawn without intervening lockfile or identity changes, AXM shall restore the prior lockfile bytes. Repairing an already reachable identity shall not establish this cleanup authority; unavailable or stale evidence shall preserve unowned content.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Separate file publications and receipt reads expose exact lockfile bytes and physical identity.
- Methods: example, decision-table
- Additional evidence: process via [`apps/cli-e2e/src/native-round-trip.e2e.test.ts`](../apps/cli-e2e/src/native-round-trip.e2e.test.ts) — Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.
- Source: [`packages/core/workspace-kernel/src/workspace-state/desired/lockfile/withdraws-new-resolutions-exactly.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/desired/lockfile/withdraws-new-resolutions-exactly.spec.ts)

##### Planning consumers share the executing phase's observations

- Requirement: `workspace/materialization/planning-observations-use-current-phase`
- Owner: `workspace-kernel`
- Statement: Planning consumers shall consume the executing workspace phase's stable document and desired-state observations, sharing equivalent reads with their caller and observing fresh inputs in a subsequent phase.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production workspace readers and invariant evaluation share real filesystem documents across registered participant ports; no mutation or remote publication is exercised.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/materialization/planning-observations-use-current-phase.spec.ts`](../packages/core/workspace-kernel/src/materialization/planning-observations-use-current-phase.spec.ts)

##### Explicit MCP cleanup preserves the native container and unselected state

- Requirement: `workspace/mcps/explicit-cleanup-preserves-unselected-state`
- Owner: `workspace-kernel`
- Statement: Explicit MCP cleanup shall remove only the selected native key, preserve other values and the native file, and require no ownership receipt or historical insertion baseline. Removing intent alone shall not select a key for cleanup.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Real native files expose complete-entry removal, retained containers, and receipt creation.
- Methods: decision-table
- Supersedes: `workspace/mcps/withdraws-eligible-native-insertions-exactly`
- Additional evidence: process via [`apps/cli-e2e/src/native-round-trip.e2e.test.ts`](../apps/cli-e2e/src/native-round-trip.e2e.test.ts) — Independent built CLI invocations must preserve durable cleanup authority and preserve native containers and unrelated content, and restore owned file artifacts across process exit.
- Source: [`packages/core/workspace-kernel/src/projection/mcps/explicit-cleanup-preserves-unselected-state.spec.ts`](../packages/core/workspace-kernel/src/projection/mcps/explicit-cleanup-preserves-unselected-state.spec.ts)

##### External MCP connections retain their exact accepted source resolution

- Requirement: `workspace/mcps/external-resolutions-remain-reachable`
- Owner: `workspace-kernel`
- Statement: AXM shall bind a Git or local MCP connection to an accepted resolution only when its source authority and declared locator identify one exact accepted package, retain that row while the connection remains desired, and use its accepted package identity for native ownership proof.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/external-mcp-resolutions-remain-reachable.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/external-mcp-resolutions-remain-reachable.spec.ts)

##### Execution review verifies current physical inputs independently

- Requirement: `workspace/planning/execution-review-rejects-intervening-edits`
- Owner: `workspace-kernel`
- Statement: Execution candidate preparation shall independently observe physical inputs before and after external execution review and refuse a candidate whose inputs change during that review, including when preparation runs inside a cached observation phase.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production candidate preparation and workspace readers use real files; filesystem and source-provider ports deterministically introduce an external script edit during review. Registry transport is substituted; no apply or remote acquisition is exercised.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/planning/plan/execution-review-rejects-intervening-edits.spec.ts`](../packages/core/workspace-kernel/src/planning/plan/execution-review-rejects-intervening-edits.spec.ts)

##### Region fences carry only a name and count only at the top level

- Requirement: `workspace/projections/fences-are-name-only-and-top-level`
- Owner: `workspace-kernel`
- Statement: AXM shall delimit a region it writes inside a human-authored file with a fence pair that carries only the region name in the file's native comment syntax, from the closed vocabulary rules, knowledge and instruction-aliases. In Markdown a fence shall count only as a whole line starting at column 0 that is exactly an HTML comment, outside any fenced code block; in hash-comment files only as a whole line starting with '#'. Whitespace inside the comment delimiters shall be tolerated, any other text shall make the line plain text, a fence name outside the vocabulary shall be left untouched, and duplicate, nested, interleaved or unpaired vocabulary fences shall be reported as malformed with the region and the problem.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Boundary rationale: Fence recognition is a pure function of file bytes, so the rule is observable without a filesystem.
- Methods: example, decision-table, property
- Derived from: `workspace/projections/native-regions-follow-planned-target`
- Source: [`packages/core/workspace-kernel/src/agent-adapters/region-fences.spec.ts`](../packages/core/workspace-kernel/src/agent-adapters/region-fences.spec.ts)

##### Native Rule and Knowledge regions follow the planned instruction target

- Requirement: `workspace/projections/native-regions-follow-planned-target`
- Owner: `workspace-kernel`
- Statement: AXM shall create, replace or withdraw a named Rule or Knowledge region only in the instruction target planned by the selected scope's settings, resolved physically and contained within its native roots, and shall leave every other file, including one with a same-named fence, untouched. A region whose recorded generation is current shall not be rewritten, whatever its body now holds; a missing or stale row shall make AXM rewrite the region once and record its generation and written-body digest. AXM shall preserve the file's foreign content and line endings, append a new region at the end of the file, ignore fences inside fenced code, refuse duplicate, nested, interleaved or unpaired fences naming the region and the problem, and restore the precise insertion baseline only for an eligible new region followed by its unchanged withdrawal. Withdrawing an absent region shall converge by withdrawing its row, and a retarget shall withdraw the rows of the previous target without touching its bytes. Explicit adoption shall bind to unchanged observed bytes, record the region's current generation and body digest, and write no file. Preview and application shall report when the entire rendered instruction file exceeds the configured reader’s UTF-8 byte limit, including local file references that the reader expands, without truncating the output.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`, `agent-interoperability`
- Boundary: platform; selection: per-change
- Boundary rationale: Physical aliases and exact instruction bytes require real temporary filesystem observations.
- Methods: example, decision-table
- Derived from: `cli/install/preserves-unrelated-and-unowned-state`
- Supersedes: `workspace/projections/native-regions-preserve-scoped-authority`
- Source: [`packages/core/workspace-kernel/src/projection/native-regions-follow-planned-target.spec.ts`](../packages/core/workspace-kernel/src/projection/native-regions-follow-planned-target.spec.ts)

##### Runtime directory proof survives distinct admitted commands

- Requirement: `workspace/settlement/runtime-directories-retire-after-withdrawal`
- Owner: `workspace-kernel`
- Statement: A transition shall persist exclusively created runtime directories in the existing container receipt store, and the final withdrawing command shall remove them only after admission releases and continuous identity plus empty-only removal proves safety.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Distinct live process-lock instances and real directory identities exercise proof transfer and finalizer cleanup.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/settlement/runtime-directories-retire-after-withdrawal.spec.ts`](../packages/core/workspace-kernel/src/settlement/runtime-directories-retire-after-withdrawal.spec.ts)

##### Candidate evaluations own their input evidence

- Requirement: `workspace/workspace-state/candidate-inputs-are-owned`
- Owner: `workspace-kernel`
- Statement: A candidate evaluation shall own its settings, inherited bindings, accepted resolutions and proposed Pack documents; mutating caller inputs or returned input evidence shall not change an existing evaluation; capturing changed inputs shall produce the changed evaluation, including at the same proposed document path; decoded URL and extended BigInt and Date values shall retain their values and types.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: memory; selection: per-change
- Boundary rationale: Production input collection and graph evaluation consume validated domain documents; ownership and proposal identity require no filesystem or transport.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/candidate-inputs-are-owned.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/candidate-inputs-are-owned.spec.ts)

##### Pack document reuse preserves ownership and phase lifetime

- Requirement: `workspace/workspace-state/pack-observations-are-phase-scoped`
- Owner: `workspace-kernel`
- Statement: Equivalent Pack document reads within an active phase shall share decoding and immutable observations; cancelling one waiter shall preserve surviving demand, abandoned reads shall be retryable, and expired observations shall not replace live reads; reuse accounting shall describe executions and reuse independently of tracing being enabled.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The production Pack manifest adapter reads real files through a counted filesystem and deferred reads make cancellation deterministic.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/adapters/filesystem/pack-observations-are-phase-scoped.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/adapters/filesystem/pack-observations-are-phase-scoped.spec.ts)

##### Physical observation reuse preserves isolation and live boundaries

- Requirement: `workspace/workspace-state/physical-observations-preserve-live-boundaries`
- Owner: `workspace-kernel`
- Statement: A stable physical observation phase shall coalesce equivalent reads and completed local failures while preserving exact path spelling, encoding and directory-option semantics; mutable byte buffers and directory results shall be independently owned by callers; mutation shall invalidate observations before writing, expired ports shall read live, and new phases shall retry local failures; cancelling a waiter shall preserve surviving demand; abandoned demand shall be retryable, with truthful execution and reuse accounting independent of tracing.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production observation ports read and mutate real files; counted and deferred filesystem calls make coalescing, failure reuse, cancellation and accounting observable.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/physical-observations-preserve-live-boundaries.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/physical-observations-preserve-live-boundaries.spec.ts)

##### Read reuse is bounded by the owning workspace phase

- Requirement: `workspace/workspace-state/read-phases-have-bounded-lifetimes`
- Owner: `workspace-kernel`
- Statement: Equivalent stable reads shall share document decoding and candidate evaluation within a phase; workspace, scope and source view shall retain distinct identities; tolerant lock status shall not replace strict read failures, and a new phase shall retry completed local failures; compatible nested calls shall join without upgrading a document-only phase to physical caching; success, failure, interruption, mutation and replacement shall retire the owning phase; a fresh verification shall not reactivate its parent; cancelling one waiter shall preserve surviving demand, abandoned work shall be retryable, and expired readers shall observe live state; logical pending resolutions shall not claim persisted lockfile validity.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: Production phase composition and document cells read real files, while deferred manifest observations make cancellation and coalescing deterministic.
- Methods: example, decision-table
- Source: [`packages/core/workspace-kernel/src/workspace-state/workspace/read-phases-have-bounded-lifetimes.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/workspace/read-phases-have-bounded-lifetimes.spec.ts)

##### Consumers cannot alter shared document observations

- Requirement: `workspace/workspace-state/shared-document-observations-are-immutable`
- Owner: `workspace-kernel`
- Statement: A consumer's attempted mutation of shared decoded settings, accepted resolutions, or raw document evidence shall not change the values observed by another consumer of those document cells.
- Class: functional
- Role: supporting
- Product goals: `workspace-intent-fidelity`, `safe-repetition`
- Boundary: platform; selection: per-change
- Boundary rationale: The production scoped cells read and decode real settings and lockfile bytes before independent consumers attempt mutations.
- Methods: example
- Source: [`packages/core/workspace-kernel/src/workspace-state/observed/shared-document-observations-are-immutable.spec.ts`](../packages/core/workspace-kernel/src/workspace-state/observed/shared-document-observations-are-immutable.spec.ts)

## Product goals

### Shared across AgentXM repositories

- `dependable-change-process` — Changes and releases land through the governed repository process with required evidence and human approval.
- `extension-adoption` — People and agents can find, install, update, and remove reusable extensions across coding agents through dependable product surfaces.
- `knowledge-access` — People and agents can discover concepts, commands, and contracts from the surface they are already using.
- `machine-automation` — Machine consumers can drive AgentXM surfaces non-interactively with complete, schema-backed results separated from diagnostics.
- `privacy-and-consent` — Observation of product use stays within the documented data boundary and under the control of the person being observed.
- `trustworthy-distribution` — Publishing and acquiring extensions preserves integrity, provenance, and immutable accepted resolutions.

### Local to AXM

- `actionable-diagnostics` — People and agents can understand invalid workspace state and recover it through ordinary commands without a repair workflow.
- `agent-interoperability` — Configured extensions realize correctly and completely for every configured coding agent's native surfaces.
- `authoring-and-creation` — Extension authors can create, evolve, and version workspace-authored extensions with explicit authority transitions.
- `platform-reach` — AXM works on every supported operating system, runtime, shell, and filesystem.
- `safe-repetition` — Every operation is safe to repeat and safe to interrupt: reruns are no-ops, failures roll back their closure, and surviving authority converges.
- `workspace-intent-fidelity` — Workspace state always reflects explicitly expressed intent, authority, and ownership — never inference, accident, or unauthorized adoption.
