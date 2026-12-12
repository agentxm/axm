# Directory Update Log

## 2026-12-12

* **Baseline (4.3.0)**. Rechecked all 258 previous items across 29 topics
  against [Effect 4.2.1](https://github.com/Effect-TS/effect/tree/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b)
  and applied practice. Reviewed exports, implementations, regression and
  type tests, AI examples, migration notes, release history and companion
  packages. The 38 topics now contain 317 checks with linked source notes.
  The bundle and pack still target `>=4.2.1 <5.0.0`. All 29 recommended
  companions publish 4.2.1 with an Effect peer of `^4.2.1`. Added the
  Cloudflare platform package, five language model providers and three atom
  bindings. Pack 4.3.0 requires knowledge 4.3.0 or later in 4.x. The
  TypeScript adoption rule remains at 4.0.1.
* **Unreleased work**. Inspected [53 commits after the release](https://github.com/Effect-TS/effect/compare/97bb35b0d030a3423dd7ddb3517adfe7a1e4592b...7e44af16a18e3cf107b567ccf0849d54f75493b9).
  Recheck CLI parse exit codes, oversized RPC messages, legacy MCP transport,
  single-schema HTTP payload errors, entity transaction recovery, sparse array
  equality and schema property collisions before relying on those changes.
  The checklists use released behavior.
* **Data and runtime**. Separated omitted values from explicit `undefined`,
  schema construction from decoding, and typed failures from mixed causes.
  Qualified equality, clock, optic and configuration choices. Clarified layer
  acquisition, borrower lifetimes, batch context, retry budgets, transaction
  re-execution, worker ownership and shutdown. Moved repeated source lists
  into linked notes beside the checks they support.
* **Integrations**. Rechecked CLI help and exit behavior, child pipes, file
  decoding, skill registration, MCP versions, Workers bindings, rate limits,
  SQL batches and migration recovery. [HTTP server lifetimes](http-server.md)
  covers middleware and cleanup after a disconnect, which can fail even
  when the endpoint [contract](http-api.md) is correct.
* **Delivery**. [Socket connections](sockets.md) covers reconnects and unread
  frames. [RPC contracts and delivery](rpc.md) covers middleware order,
  acknowledgement and cancellation independently of transport.
  [Cluster entities](cluster-entities.md) addresses losing activation state
  or replaying a request when ownership moves.
* **Recovery**. [Persisted queues](persisted-queues.md) separates duplicate
  offers from repeated processing after worker loss. The released
  `DurableQueue` implementation and Cloudflare lease tests exercise that
  boundary. [Durable workflows](durable-workflows.md) covers a different
  risk, repeating external work when a suspended activity resumes.
* **State and tools**. [Key-value storage](key-value-storage.md) checks
  whether old records decode and expiration works on the backing store.
  [Atoms and invalidation](reactivity.md) covers stale subscriptions and
  hydration races. [Language models and tools](language-models.md) addresses
  provider schema limits, duplicate execution and incomplete streams.
* **Applied references**. [AXM](https://github.com/agentxm/axm/tree/3ba57263142437b7046ef2c27ed0663a23fe31c3)
  (4.2.1 catalog) supplied service, configuration, CLI, module and test
  cases. [opencode](https://github.com/anomalyco/opencode/tree/ea5c269094dd28e5269497f21c37d666747f0b41)
  (4.1.0 catalog) supplied embedded servers, IPC, sockets and concurrency.
  [Alchemy](https://github.com/alchemy-run/alchemy/tree/7a86cceafbaecf9837326e7d4c06f10772e851fc)
  (`~4.2.0` catalog, 4.2.0 override) supplied Worker, persistence and model
  adapters. [LiveStore](https://github.com/livestorejs/livestore/tree/b7e3d4a777128e8720f1a128b5ee5c41d1c16285)
  (4.1.4 catalog) illustrated worker ownership.
  [effect-local](https://github.com/lucas-barake/effect-local/tree/4ad70672bb7e4d5199546b4f33845d3d5e8cca23)
  (4.0.0 development, `~4.0.0` peer) supplied replica, workflow and RPC
  examples. [dfx](https://github.com/tim-smart/dfx/tree/309ef0887a59214aef1d5478a179bbcf84447c0b)
  (`^4.1.0` development, `^4.0.0` peer) illustrated reconnect and shard
  identity. Older consumers illustrate decisions. Released source determines
  current API behavior.
* **Scope**. Compared core and subpath exports with usage in those projects.
  Experimental UI hosts and rendering currently have mostly fixtures and
  framework-specific examples in this sample. Revisit them separately from
  reusable atom state. The sample did not establish recurring use of
  `effect/chat` platform capabilities, event journal replay, experimental
  protobuf descriptors or generated GraphQL operations. Keep protocol-specific
  checks open for such evidence. Worker transfer, SQL migration, parsing and
  retry decisions fit existing topics. Deployment policy, project layout,
  provider selection and domain-specific formats remain application choices.
* **Verification**. Ran 1,474 tests from 35 upstream files with the released
  npm packages and strict TypeScript and Node probes, including SQLite,
  HTTP, MCP, queue redelivery, workflow identity and RPC middleware order.
  Tried design, review, maintenance and implementation requests in isolated
  local installs. Adjusted search terms after missed lookups for idempotency,
  cancellation and scheduled retries. The trials did not measure field
  effectiveness or exercise production deployments.

## 2026-12-11

* **Baseline (4.2.0)**. Reviewed the [changes from 4.1.5 through 4.2.1](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/CHANGELOG.md#421)
  at `97bb35b0d030a3423dd7ddb3517adfe7a1e4592b`. Pack and knowledge now
  recommend `>=4.2.1 <5.0.0` for core and twenty companion packages. Each
  companion published 4.2.1 with a `^4.2.1` Effect peer. The pack requires
  knowledge `>=4.2.0 <5.0.0`. The adoption rule stays at 4.0.1.
* **Five new topics**. [Module APIs and exports](module-apis.md) covers public
  naming, import paths, service accessors, and direct and piped calls. A
  working implementation can still expose private paths or lose inference
  through an overload. Those decisions also arise in pure modules without a
  service or schema. [CLI](cli.md) covers parsing, prompting, and reporting
  outcomes to users and scripts. [Child processes](child-processes.md) covers
  pipe stalls, exit signals, and termination beyond the lifetime of a fiber.
  [Agent Skills](agent-skills.md) separates metadata acceptance from file
  fidelity. [MCP servers](mcp-servers.md) covers per-call dependencies and
  differences between advertised schemas, structured results, and displayed
  content. Each decision can arise independently. The bundle now has 29 topics.
* **Integration boundaries**. Updated filesystem selection and removal,
  cookie identity, retry budgets, API redaction and router isolation, client
  error serialization, SQL batch guarantees, and SQLite rollback tests.
  Added checks for YAML errors, generated schemas, missing keys, and the
  timing of environment snapshots.
* **Runtime and testing**. Covered missing services, selective layer reuse,
  preloading and readiness, shared worker memory, supervision, fiber diagnostics,
  terminal and console tests, span names, permit waits, and OTLP overload.
* **Evidence**. Reviewed selected upstream sources and regression tests.
  [AXM at b634b79](https://github.com/agentxm/axm/tree/b634b79688ab377ee00f0a12be3f5e89e7603c97)
  uses Effect 4.2.1 and illustrates command routing, hook I/O, public imports,
  and separate skill validation. Effect UI DevTools at the release commit
  illustrates toolkit registration. Local 4.2.1 probes checked schema defaults,
  skill serialization, imports, direct and piped calls, and type errors for
  invalid inputs and missing services. No upstream suite or field trial ran.
* **Scope**. Revisit experimental Effect UI as a separate bundle when
  representative applications demonstrate recurring query, hydration, and
  rendering decisions. Chat adapters, protobuf, event replay, durable workflows,
  persisted queues, and broader AI orchestration remain candidates pending
  similar evidence. None changes the TypeScript adoption rule.

## 2026-11-11

* **Baseline (4.1.1)**: Reviewed the release delta from Effect `4.1.0` through
  `4.1.4`, pinned to upstream commit
  `289a53f7b1fc40049219c6e69022db2fb859c356`. Raised the knowledge and pack
  companion ranges to `>=4.1.4 <5.0.0`; all twenty recommended companion npm
  packages have 4.1.4 releases with core `^4.1.4` peers. Knowledge and pack are
  version `4.1.1`, and the pack requires knowledge `>=4.1.1 <5.0.0`. The
  unchanged `use-effect` rule remains `4.0.0`.
* **HTTP API**: Added contract-owned query/header span redaction with
  `HttpApi.RedactedNames`, including composed APIs, nested query keys, and
  unfiltered error-message/user-agent attributes. Extended request-size checks
  to buffered bodies and their deployed adapters. Combined contract definition
  and client/OpenAPI derivation in one item to retain ten checks.
* **HTTP client**: Distinguished response acquisition from body-read deadlines
  and per-attempt from whole-retry budgets. Checked cancellation before headers
  and scope-owned cleanup after headers against the released `withScope` and
  `timeout` contracts.
* **SQL**: Made driver-specific service requirements and transaction-owned
  fiber lifetimes explicit. Linked service type tests and regression tests for
  statements and nested transactions after a transaction or savepoint ends.
* **Testing and telemetry**: Added a sleeping-finalizer case under interruption
  and first-use `TestClock`. Refreshed telemetry migration references for
  default Unset span status, unspecified metric units, and SQL transaction
  child spans under the existing dashboard-verification check.
* **References and limits**: Re-inspected relevant upstream source, regression
  tests, and type tests. Re-read opencode's HTTP recorder and Bun Effect test
  harness at `432d870b02683d2e40e895ddc70d437189b25276`, confirming its declared
  Effect 4.0.1 catalog; these are applied examples, not evidence for 4.1.4
  behavior. Unchanged official and applied references retain their earlier
  pins. This was a release-delta source and checklist review: no upstream test
  suites, application builds, benchmarks, or checklist field trials were run.
* **Scope**: Retained all twenty-four topics and their five-to-ten-item form.
  Existing schema, concurrency, cache, stream, and time checks cover many of
  the intervening fixes. New AI, MCP, CLI, JOSE, Rational, and Cloudflare Cluster
  APIs do not by themselves establish an uncovered checklist need.

## 2026-10-29

* **Scope (4.1.0)**: Consolidated the topic-admission policy in the root index's
  Scope and inclusion section, with a link from the pack README. Require a
  consequential recurring Effect-specific decision, credible evidence, concise
  review form, and an uncovered owner before adding a topic. Retained all
  twenty-four topics and the separate adoption rule.
* **Baseline**: Reviewed the release delta from `4.0.6` through `4.0.7` and
  `4.1.0` at upstream commit `9a91b1926a5fbfaffd302a7a41a94d4d53a1154e`.
  Refreshed official source pins (88 distinct paths confirmed at the tag),
  inspected changed contracts and selected
  regression tests, and raised pack and knowledge companion ranges to
  `>=4.1.0 <5.0.0`. All twenty recommended companion npm releases exist at
  4.1.0 and require core `^4.1.0`. Pack and knowledge are version `4.1.0`; the unchanged
  `use-effect` rule remains `4.0.0`.
* **Filesystem**: Covered `readDirectoryEntries` for custom implementations,
  consistent directory wrappers, derived `glob`, and explicit glob root,
  dotfile, symlink, and unreadable-directory expectations.
* **SQL correction**: Storage-backed `sqlite-do` now uses
  `SqlClient.makeWithTransaction`: `afterCommit` waits for the outermost commit
  and concurrent nested siblings are serialized. Removed the stale immediate-
  callback caveat; retained dialect verification and durable-delivery limits.
  Added empty-batch handling before nonempty SQL row helpers and linked the
  relocated filesystem migration loader.
* **HTTP**: Added origin-aware cookie storage, bounded opt-in buffering when
  Fetch cannot stream uploads, raw-error-property redaction awareness, and
  upgrade-response narrowing and cleanup checks. Linked optional Problem
  Details contracts and middleware without prescribing that representation;
  this preserves the application-ownership decision recorded on 2026-08-17.
* **Time and concurrency**: Added cron overlap policy, ISO duration boundary
  constraints, and scoped semaphore acquisition without an interruption gap.
  Existing cancellation and timing checks cover the corrected pool fairness,
  SQLite acquisition, and Fibonacci schedule behavior.
* **Streams and operation**: Distinguished upstream failures from sink error
  recovery; added unobserved-finalizer logging policy and string-record config
  whitespace/empty-value tests. Linked streaming CSV as an optional format
  adapter under the existing streams topic.
* **Crypto**: Folded explicit crypto-family layer provision into services and
  linked test substitution guidance replacing `TestCrypto`. A release alone
  does not establish a distinct unmet need for a crypto checklist; algorithm
  selection and security policy are not inferred from API availability.
* **References and limits**: Re-inspected the pinned opencode HTTP recorder and
  keyed-mutex tests for client decoration, redaction, and readiness signaling;
  retained their declared Effect 4.0.1 baseline and commits. Other applied
  snapshots retain their earlier review dates. This is a release-delta source
  review and checklist design review, not a full upstream code audit. No
  upstream suites, application builds, benchmarks, or field studies were run;
  source review does not establish runtime correctness or checklist effectiveness.
* **Not adopted**: AI, MCP, RPC, cluster, event-log, persistence, CLI, and process
  changes do not justify new topics in this refresh. Their upgrade procedures
  remain in upstream migration/release resources. Schema and collection fixes
  largely satisfy existing boundary, identity, and round-trip checks.


## 2026-10-27

* **Audit corrections (4.0.1)**: Raised the knowledge and pack npm compatibility
  floor to `4.0.6`, matching the APIs and mixed-cause behavior the checklists
  prescribe. Confirmed that all recommended companion packages have 4.0.6
  releases with a core `^4.0.6` peer requirement; future releases and every
  adapter/runtime combination remain unvalidated. The pack now requires the
  corrected knowledge bundle and explicitly describes its all-TypeScript
  adoption/migration rule, with a standalone knowledge installation route.
* **Lifetime boundaries**: Distinguished `ScopedCache` eviction from scoped
  borrowing and routed in-use resource protection to keyed resource sharing.
  Bounded HTTP Worker `waitUntil` work by its shared 30-second post-response
  allowance and directed longer or delivery-critical work to durable ownership.
* **Reference corrections**: Labeled the opencode config/composition example
  historical beta.83 evidence and qualified the upstream layer-composition
  example's quoted SQL interpolation and missing row validation.

* **Identity and compatibility**: Renamed the knowledge bundle and pack from
  `effect-v4` to `effect`, and the rule from `use-effect-v4` to `use-effect`,
  starting all three at `4.0.0`. The major version tracks
  Effect compatibility; minor and patch versions advance independently.
  Added companion metadata for core Effect, platform and SQL adapters,
  OpenTelemetry, Vitest, and the OpenAPI generator, bounded to Effect 4.x
  and checked against the official `effect@4.0.6` package list. The reviewed
  API baseline remains `4.0.6`; checklist content is unchanged by the rename.

* **Retarget**: Reviewed the release delta from Effect `4.0.0` through
  `4.0.6` and refreshed the twenty-four checklists' official source pins.
  Confirmed that all 73 distinct current source, guide, and test paths exist
  in the `effect@4.0.6` release. Removed old line locators rather than carrying
  them onto changed files. Kept the historical rc.113 parsing reference;
  selective applied-example changes are recorded below.
* **HTTP API**: Added explicit trusted-proxy policy and spoofed-chain checks.
  Extended streaming coverage to request payloads, bounded total and element
  sizes, cancellation, and the 400/413 distinction. Reviewed middleware and
  streaming upload regression tests.
* **HTTP client**: Added `Retry-After`, manual fetch redirects when using
  `HttpClient.followRedirects`, and replacement semantics for custom query
  redaction names.
* **Filesystem**: Distinguished lexical containment via `Path.resolveWithin`
  from symlink containment. Covered `lstat`, the final-component and platform
  limits of `noFollow`, and lossless handling of bigint file metadata.
* **SQL**: Added commit-dependent side effects and nested rollback/failed
  commit checks. `SqlClient.afterCommit` does not guarantee durable delivery;
  the `sqlite-do` implementation runs callbacks immediately. Reviewed the
  contract and post-commit regression tests.
* **Cancellation and errors**: Added shared-lookup abandonment, invalidation
  during computation, and new acquisition during abandoned cleanup. Added
  mixed-cause recovery checks: defects prevent typed recovery, but an
  accompanying interruption alone does not. Reviewed cache, keyed resource,
  and mixed-cause tests.
* **Date and time**: Distinguished sub-day elapsed arithmetic from calendar
  arithmetic across DST and linked the gap/repeated-hour regression tests.
* **Observability**: Added upgrade checks for downstream telemetry consumers
  affected by signal names, attributes, metric shapes, and interruption status.
* **Version policy**: The index now includes experimental APIs, which can
  change in patch releases. Corrected the pack README's stale rc.112 baseline.
* **Conventions adopted**: Applied the reference review's recommendations:
  `Effect.fn` / `fnUntraced` for reusable generator functions, runner-neutral
  test-harness guarantees, explicit readiness/release signals in concurrency
  tests, and package/path-qualified service identifiers. Kept layer placement
  flexible and public requirements inspectable; added offline substitution and
  custom-harness verification expectations.
* **Reference selection**: Recorded role/version/commit selection policy and
  retained public Effect APIs as the baseline. Replaced the historical beta.83
  HTTP recorder citation with opencode's reviewed client decorator at
  `432d870` (Effect catalog 4.0.1). Repointed and explicitly labeled Alchemy's
  native async Worker boundary at `59fd117`. Other historical applied-example
  pins remain unchanged. The pack now distinguishes current, historical,
  demo, platform-native, and project-specific references.
* **Not adopted**: Most stream, finalizer, queue, schema, and runtime fixes
  strengthen existing checks. New AI, event-log, workflow, GraphQL, networking,
  CLI, archive, and diff APIs do not justify expanding this bundle's topics.
* **Evidence ceiling**: This is a source-reviewed candidate refresh, using
  release contracts, selected regression tests, and current reference-repository
  samples. No upstream test suite or reference application was executed, and
  no field validation is claimed. The separately recorded convention review's
  recommendations were adopted after explicit user approval; adoption does
  not establish runtime or field effectiveness.

## 2026-10-01

* **Retarget**: Reviewed the twenty-four checklists against the changes from
  Effect `4.0.0-rc.117` through `4.0.0-rc.118` to the stable `4.0.0` release
  and refreshed all official Effect source pins. Historical applied-example
  pins remain unchanged.
* **Correction**: rc.118 moved `effect/unstable/*` modules to `effect/*` and
  renamed `effect/httpapi` to `effect/http-api`. Repointed the HttpApi,
  HttpClientError, SqlClient, SqlError, and HttpServerResponse test links.
  The index now defines version sensitivity by the `@stability unstable` tag,
  not the import path. Most HTTP, HTTP API, and SQL modules keep that tag.
* **Correction**: 4.0.0 consolidated the pre-release changesets. The
  own-property parsing reference in [Schema boundaries](schema-boundaries.md)
  now points to the rc.113 entry in the package changelog.
* **HTTP API**: The parse-options check now covers the per-slot annotations
  added in rc.118. A slot annotation such as `HeadersParseOptions` outranks
  `ParseOptions` at any level and can keep strict body parsing from rejecting
  transport headers. The edge-wiring check notes that `HttpRouter.serve` builds
  its app privately (rc.118), so services shared with sibling layers must be
  provided outside it.
* **Branded types**: Since 4.0.0, `Schema.brand` is type-only. Schema
  representations and generated code omit the brand. The
  representation-change check now covers rebuilding a schema from either.
* **Resource safety**: Added a check to close only scopes the code created.
  Since rc.118, `Scope.close` and `Scope.closeUnsafe` require a
  `Scope.Closeable`.
* **Iteration**: Added a check for repetition bounded by both a count or
  schedule and a stop condition. Since rc.118, `Effect.repeat` with `times` or
  `schedule` keeps the source result type, because the bound may end
  repetition before a refinement holds.
* **Keyed resource sharing**: The acquisition-failure check now asks whether
  failure surfaces at preload or first use. Since rc.118, `LayerMap` skips
  preloading keys with a zero idle time-to-live, which is the default.
* **Testing**: Linked `TestSchema`, now `@stability unstable`. 4.0.0 renamed
  `verifyLosslessTransformation` to `verifyRoundTrip`.
* **Not adopted**: No checklist item names the new successes-first tuple order
  of `partition` and `separate` (4.0.0), but callers migrating from earlier
  pre-releases must swap the tuple. This matters most where both sides share
  one type. Fixes to `Effect.race` loser interruption, `Queue` batch takes, `Cache` and
  `MutableHashMap` retention, PostgreSQL and SQLite failed-`COMMIT` handling,
  scope finalizer interruptibility, and `ManagedRuntime` disposal ordering
  strengthen behavior the checklists already require. `Arbitrary.configureGlobal`,
  the Schema check renames, and the AI, MCP, cluster, workflow, RPC, Atom, and
  CLI changes fall outside the topics. 4.0.0 requires TypeScript 5.9 or newer,
  and `@effect/vitest` requires Vitest 5.
* **Evidence ceiling**: This refresh reviews source, changelogs, and migration
  documents; it does not claim execution of the upstream suites, re-review of
  applied example repositories, or field validation of the checklists.

## 2026-09-22

* **Retarget**: Reviewed the twenty-four checklists against the changes from
  Effect `4.0.0-rc.115` through `4.0.0-rc.117` and refreshed all official
  Effect source pins. Historical applied-example pins remain unchanged.
* **Correction**: Repointed the fast-check migration reference in
  [Testing](testing.md). rc.116 removed `ARBITRARY-MIGRATION.md` and moved its
  content into the consolidated Schema migration guide.
* **HTTP API**: Added a check for `HttpApi.ParseOptions`, new in rc.116. Parse
  options set at the API, group, or endpoint level are replaced, not merged,
  by a nearer level, and a strict excess-property policy also rejects
  undeclared headers. [Schema boundaries](schema-boundaries.md) now allows the
  excess-property decision to sit on the owning contract.
* **SQL**: Added a check that the dialect client supports the transaction
  shape relied on. In rc.116 `sqlite-do` gained nested transactions with
  independent child rollback, but it still does not support concurrent sibling
  transactions or asynchronous work inside a transaction. rc.117 releases
  savepoints after nested transactions complete, and custom clients opt in
  through `releaseSavepoint`. This supersedes the 2026-08-17 note that
  `sqlite-do` rejects nested transactions. Cloudflare Workers now links the
  Durable Object SQLite client.
* **Date and time**: The timestamp-codec check now covers the time zone a
  driver applies on write. It cites the rc.116 `sql-pg` change: timestamps now
  decode as `Date`, and `Date` parameters bind as `timestamptz`, so inserting
  one into a `timestamp` column applies the session `TimeZone`.
* **Config**: Linked ByteSize parsing. Since rc.116, `ByteSize.Input` accepts
  only canonical integer strings, so sizes from outside input need
  `Config.ByteSize` or `ByteSize.fromString`.
* **Not adopted**: The rc.116 `SchemaGetter`, `SchemaTransformation`, `Stream`,
  and `Effect.orElseSucceed` API changes do not appear in any checklist item.
  The experimental Schema JIT and AOT compilers, AI, MCP, cluster, `NetAddress`,
  and YAML changes fall outside the topics. Fixes to `Pool.makeWithTTL` usage
  retention (rc.117) and `RcRef` zero idle time-to-live (rc.116) need no
  checklist change.
* **Evidence ceiling**: This refresh reviews source, changelogs, and migration
  documents; it does not claim execution of the upstream suites, re-review of
  applied example repositories, or field validation of the checklists.

## 2026-09-11

* **Retarget**: Reviewed the twenty-four checklists against the changes from
  Effect `4.0.0-rc.112` through `4.0.0-rc.115` and refreshed all official
  Effect source pins. Historical applied-example pins remain unchanged.
* **Config and filesystem**: Refreshed Config references and the layer,
  resource, and logging examples that use its renamed constructors. Added a
  ByteSize reference for the filesystem size and offset API changes.
* **Testing**: Added native Arbitrary and fast-check migration references.
  Made property-result handling and retention of failing inputs across
  generator upgrades explicit; reviewed current `@effect/vitest` examples.
* **Schema**: Added checks for excess-property policy and boundaries that
  require own fields, plus references for operation-wide parsing options and
  the changed inherited-field behavior. Reviewed parser regression tests.
* **SQL**: Added native PostgreSQL client and codec sources; clarified driver
  representations and prepared-statement compatibility with connection
  poolers. Reviewed the current PostgreSQL library and integration-test cases.
* **HTTP API**: Added a bodyless-response and resource-release check, grounded
  in the rc.115 Web response regression tests.
* **Evidence ceiling**: This refresh reviews source and test definitions; it
  does not claim execution of the upstream suites or field validation of the
  checklists. The existing use protocol and validation plan remain in force.

## 2026-09-08

* **Discovery**: Replaced the abbreviated root index entry summaries with each
  concept's exact frontmatter `description`, so a reader browsing the index and
  a reader arriving from search see the same selection text for every topic.
* **Correction**: Corrected the root index introduction, which claimed each
  topic contains eight checks while [Observability](observability.md) carries
  nine. The introduction now states the five-to-ten-item form already declared
  in the maintenance section.

## 2026-08-29

* **Discovery**: Replaced the taxonomy-heavy publisher description with a
  reader-job description: consult the bundle when designing, implementing,
  maintaining, or reviewing Effect v4 TypeScript.
* **Packaging**: Published the checklist replacement as `1.0.0`, then issued
  `1.0.1` with redundant end-of-file whitespace removed so the canonical
  source and immutable registry artifact remain identical.
* **Replacement**: Re-authored all twenty-four Effect topics as independent
  eight-item `Checklist` concepts for design, implementation, maintenance,
  and review. Removed the routing conditions, preconditions, phase labels,
  long-form API instruction, and retired-skill lineage that made the previous
  guide corpus expensive to consult.
* **Evidence**: Consulted Effect `4.0.0-rc.112` source, tests, and official
  `ai-docs`, then checked current revisions of opencode, LiveStore, Alchemy,
  effect-local, dfx, and effect-http-recorder for applied patterns before
  authoring the replacement checklists.
* **Lifecycle**: Made the bundle standalone and moved version policy to the root
  index: the exact authoring baseline is Effect `4.0.0-rc.112`, with the
  checklists treated as stable within major version 4 while version-sensitive
  APIs are confirmed through linked sources.
* **Checklist review**: Reviewed the corpus against the checklist-design
  interaction and lifecycle guidance. Named `reporting-review` as the primary
  mode, made evidence and failed-item behavior explicit, documented interruption
  recovery, and labeled the corpus source-reviewed but not field-validated.
  Added comparison measures, review triggers, adaptation bounds, and
  replacement or retirement conditions without adding per-topic routing.

## 2026-08-24

* **Boundary**: Refined [Date and time](date-and-time.md) so an effective
  repository, module, or task instruction owns the date representation for its
  bounded concern. Effect `DateTime.Utc` remains the default when Effect owns
  that representation; scoped Temporal or native `Date` values can coexist
  with Effect `Clock`, `TestClock`, and effectful timing primitives.
* **Retarget**: Re-pinned official Effect sources and the bundle baseline from
  `4.0.0-rc.110` to `4.0.0-rc.111` after comparing the releases. Re-reviewed
  guides that cite changed upstream files and spot-checked unchanged pins.
* **Correction**: Recast `Result` as intentional success-or-expected-failure
  data rather than universally forbidding it at Effect and outbound boundaries.
  Effect-owned operations still default to the typed error channel; per-item,
  aggregate, pure, and explicit boundary outcomes may use `Result`, while
  defects and interruption remain outside it.
* **Correction**: Made the Cloudflare pre-close macrotask yield conditional on
  verified dispatcher scheduling. The supporting evidence comes from one
  shared implementation lineage and no longer reads as a universal platform
  invariant.
* **Addition**: Recorded rc.111's merged source-and-finalizer causes and its
  dual standalone Optic operations. Added an explicit evidence ceiling and a
  release refresh policy to the root index.

## 2026-08-18

* **Correction**: Revised [SQL](sql.md) to distinguish statement-local domain
  handling from repository, service, handler, and scheduler failure policy.
  Ordinary statements and transaction participants now explicitly preserve
  `SqlError`; repeated defect conversion belongs once at an owning boundary.
  The guide also corrects one official walkthrough from “the upstream default”
  to an example-specific policy, routes nested reasons to `catchReason` and
  `catchReasons`, distinguishes `catchTag` from `mapError`, and requires
  serialization and deadlock retry to enclose the complete transaction.

## 2026-08-17

* **Creation**: Added [SQL](sql.md) and [Date and time](date-and-time.md). SQL
  earned a concept because `SqlError` carries exactly one tag and discriminates
  one level deeper in `reason`, so the reflex `Effect.catchTag("UniqueViolation")`
  does not compile and the correct move (`Effect.catchReason`) is not guessable
  from the type; transaction ownership and query text in traces have no other
  owner in this bundle. Date and time earned a concept because the instant
  carrier, the boundary transform, and where "now" comes from are three separate
  decisions that get conflated: `DateTime.now` reads the `Clock` reference and is
  therefore testable, while `DateTime.nowUnsafe` is not, and the Schema transform
  family (`DateTimeUtc`, `DateTimeUtcFromDate`, `DateTimeUtcFromString`,
  `DateTimeUtcFromMillis`) must match the driver's storage representation.
* **Convention**: Adopted a three-tier source preference, documented in the root
  [index](index.md). Prefer an immutable permalink carrying a tag or commit;
  then a versioned publisher doc URL where the publisher versions its docs; and
  only where neither exists, a live URL. Tier-3 entries must carry `author` and
  `last_modified`, because a live URL has no other recency signal; tier-1 and
  tier-2 entries do not, because the tag or version already is that signal. The
  Effect v4 API reference is not version-pinned, so it is linked once per guide
  as a browsable route and never used as a per-claim footnote — nothing that
  verifies a claim may silently drift. Source-id prefixes were extended with
  `api-`, `otel-`, `pg-`, and `sqlite-` alongside the existing `src-`, `docs-`,
  `test-`, `schema-`, `applied-`, `origin-`, and `cf-`.
* **Correction**: The post-response telemetry flush ordering in
  [Cloudflare Workers](cloudflare-workers.md) was inverted. Scope close *is* the
  flush: `OtlpExporter.make` registers a scope finalizer that performs the final
  export, and a `Flusher.flush` issued after close is a no-op because the
  finalizer already deregistered the exporter. The guide previously implied
  flush-then-close. Recorded alongside it: `Otlp.layer`, `Otlp.layerJson`, and
  `Otlp.layerProtobuf` are annotated `Layer<never, …>`, and that annotation
  legally erases `OtlpExporter.Flusher` — so a Worker wired through `Otlp.layer`
  cannot `yield* OtlpExporter.Flusher` at all, and must wire `OtlpTracer.layer`,
  `OtlpLogger.layer`, and `OtlpMetrics.layer` individually if it intends to
  flush explicitly.
* **Boundary**: Declined six candidate entries as application-specific rather
  than portable Effect knowledge. RFC 9457 problem-details — an HTTP
  representation choice, not an Effect failure-modeling decision. Log-level
  selection — an operational policy that varies per deployment. Optimistic-
  concurrency version columns — a data-model pattern independent of the SQL
  client. "Do not test config plumbing" — a testing-taste claim with no
  version-specific Effect content. Server/client layer-module placement — a
  repository layout convention, not a Layer semantics rule. "Raw millisecond
  arithmetic is prohibited" — overstated as a prohibition: `Duration.Input`
  admits a bare millis number by design, so the honest guidance is to choose the
  carrier deliberately, which [Date and time](date-and-time.md) now does.
* **Provenance**: [SQL](sql.md) deliberately follows the spine observed in the
  applied corpus — client wiring, statement construction, `SqlError` reason
  handling, `SqlSchema` at the boundary, transaction ownership — rather than
  upstream's documented `Model.Class` -> `Migrator` -> `SqlModel` spine. The
  applied references reach for `SqlSchema` and raw statements far more than for
  `Model.Class`, dialect clients differ materially in what they support (D1 ships
  no migrator; sqlite-do rejects nested transactions), and the upstream spine
  front-loads a modeling commitment most readers arrive after having already
  made. Upstream's spine is reachable from the guide; it is not the entry route.
* **Retarget**: Re-pinned the corpus target to `Effect 4.0.0-rc.110` in the
  root index (previously `4.0.0-beta.107`) after verifying from npm dist-tags
  and the `effect@4.0.0-rc.110` tag that the rc line directly continues the
  beta line. Every materially version-specific claim was re-verified against
  the rc.110 sources rather than mechanically renamed.
* **Provenance**: Replaced each guide's sole retired-skill source with
  official Effect sources (ai-docs documents, module source, and tests,
  tag-pinned to `effect@4.0.0-rc.110`) plus revision-pinned applied
  references where a pattern was actually observed; retired-skill sources
  remain as lineage only. Added machine `verified` events recording when each
  guide was checked.
* **Correction**: Removed Effect v3 carryovers and stale beta-era notes:
  `Effect.iterate`/`Effect.loop` (gone in v4) replaced with `Effect.whileLoop`,
  `Effect.gen` loops, `Stream.iterate`, and `Effect.repeat` in
  [Iteration](iteration.md); `Record.partitionMap` and Option-based
  `Array.filterMap` corrected in [Collections](collections.md); the `it.scoped`
  trap documented in [Testing](testing.md); the wrong `beta.107` rename note
  removed from [Error modeling](error-modeling.md).
* **Boundary**: Re-scoped [HTTP API](http-api.md) as platform-neutral (its
  claims verify on any platform) and made
  [Cloudflare Workers](cloudflare-workers.md) the sole owner of Workers
  runtime semantics; Cloudflare-platform assertions now cite Cloudflare
  documentation explicitly. Duplicated rules across neighboring guides were
  consolidated to single owners with cross-references.
* **Creation**: Added [HTTP client](http-client.md) (outbound HTTP with typed
  failure, retry, and substitution) and
  [Keyed resource sharing](keyed-resource-sharing.md) (RcMap, LayerMap, Pool)
  after an evidence review of current official rc.110 API support and applied
  references; six other candidate guides were declined as folds into existing
  guides.

## 2026-08-12

* **Creation**: Established the Effect v4 knowledge bundle with twenty guides
  grouped by data modeling, failure, application structure, lifetimes and
  concurrency, platform integration, and verification.
* **Conversion**: Migrated the bodies of twenty retired predecessor skill
  packages into this bundle. Each guide's `sources` entry records the exact
  retired package it came from as a permalink, for attribution only; nothing in
  this bundle reads or requires those packages, and they are no longer
  published. Each guide opens with the routing conditions that were previously
  carried by the predecessor's skill description.
* **Convention**: Adopted `type: Guide` for normative decision guidance
  consulted while making a judgment, reserving `Playbook` for step-wise
  procedures that produce ordered actions. This bundle currently contains no
  `Playbook` concepts.
* **Convention**: Pinned the target version (`Effect 4.0.0-beta.107`) once in
  the root index instead of repeating it in every concept. Version-specific API
  claims were marked inline in the guides that made them, at the time
  [Error modeling](error-modeling.md) and [HTTP API](http-api.md).
