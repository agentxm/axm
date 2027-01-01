---
type: Guide
title: Pruning a test suite
description: Find tests, assertions, fixtures, and matrix cases to remove, and verify that the remaining suite still detects the failures that matter.
tags: [testing, test-suite-reduction, pruning, regression-testing, test-maintenance]
status: stable
sources:
  - title: Evaluating Test-Suite Reduction in Real Software Evolution
    resource: https://mir.cs.illinois.edu/marinov/publications/ShiETAL18TSRinReal.pdf
  - title: Coverage Is Not Strongly Correlated with Test Suite Effectiveness
    resource: https://www.cs.ubc.ca/~rtholmes/papers/icse_2014_inozemtseva.pdf
  - title: An Empirical Analysis of Flaky Tests
    resource: https://mir.cs.illinois.edu/marinov/publications/LuoETAL14FlakyTestsAnalysis.pdf
  - title: "NIST — DOs and DON'Ts of testing"
    resource: https://csrc.nist.gov/Projects/automated-combinatorial-testing-for-software/software-testing-methodology/dos-and-don-ts-of-testing
  - title: Software Engineering at Google — Unit testing
    resource: https://abseil.io/resources/swe-book/html/ch12.html
  - title: Google Testing Blog — Change-Detector Tests Considered Harmful
    resource: https://testing.googleblog.com/2015/01/testing-on-toilet-change-detector-tests.html
  - title: Microsoft — EF Core, Choosing a testing strategy
    resource: https://learn.microsoft.com/en-us/ef/core/testing/choosing-a-testing-strategy
  - title: "Google Testing Blog — What Makes a Good End-to-End Test?"
    resource: https://testing.googleblog.com/2016/09/testing-on-toilet-what-makes-good-end.html
  - title: Pact Docs — Writing Consumer tests
    resource: https://docs.pact.io/consumer
  - title: Jest — Snapshot Testing
    resource: https://jestjs.io/docs/snapshot-testing
  - title: Playwright — Visual comparisons
    resource: https://playwright.dev/docs/test-snapshots
  - title: Microsoft — EF Core, Applying Migrations
    resource: https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying
  - title: Introduction to Hypothesis
    resource: https://hypothesis.readthedocs.io/en/latest/tutorial/introduction.html
  - title: Go Fuzzing
    resource: https://go.dev/doc/security/fuzz/
  - title: Grafana k6 — Load test types
    resource: https://grafana.com/docs/k6/latest/testing-guides/test-types/
  - title: Principles of Chaos Engineering
    resource: https://principlesofchaos.org/
  - title: W3C — WCAG Evaluation Methodology (WCAG-EM) 2.0
    resource: https://www.w3.org/TR/WCAG-EM/
  - title: OWASP — Authorization Regression Testing Cheat Sheet
    resource: https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Regression_Testing_Cheat_Sheet.html
  - title: ArchUnit User Guide
    resource: https://www.archunit.org/userguide/html/000_Index.html
  - title: Michael Feathers — Characterization Testing
    resource: https://michaelfeathers.silvrback.com/characterization-testing
  - title: Cucumber — Gherkin Reference
    resource: https://cucumber.io/docs/gherkin/reference/
  - title: GitHub Docs — Viewing job execution time
    resource: https://docs.github.com/en/actions/how-tos/monitor-workflows/view-job-execution-time
  - title: GitHub Docs — GitHub Actions billing
    resource: https://docs.github.com/en/billing/concepts/product-billing/github-actions
generated: { by: codex/gpt-6, at: 2026-12-03T10:57:41Z }
---

# Pruning a test suite

## Objective

Reduce the effort it takes to decide whether a change is fit to ship while preserving the suite’s ability to expose failures that matter. Start with one cluster of tests that costs time to run, diagnose, or update. Ask **what change could make the product wrong while every remaining test still passes?**

## Desired outcomes

- **Timely detection.** A consequential regression still fails a check in time for someone to act, whether that means correcting a change before merge or stopping a rollout.
- **Lower maintenance effort.** A behavior-preserving refactor requires fewer edits to expectations. When a business rule changes, its authoritative examples are easy to find and update.
- **Clearer failures.** The result tells a maintainer which promise broke and helps locate the cause. Keep a second failure signal when it adds useful information, such as the consequence visible to a customer.
- **Savings that address the original problem.** Judge the cut by what prompted the review, such as time waiting for CI, time spent diagnosing failures, or the number of baselines that need inspection. Counting deleted tests tells you how much the suite shrank.

## Guiding principles

1. **Start with the promise.** Identify who relies on the behavior, under which conditions, and what failure the test would reveal. A decision to retire the promise can justify removing its last test. An unfamiliar promise calls for investigation.
2. **Compare what each check contributes.** Trace the setup, action, boundary, and observed result. A unit test can pinpoint an incorrect price before merge. A checkout test can catch the correct price being lost on the way to the customer. Both can earn their cost.
3. **Make the smallest cut that achieves the benefit.** Remove a brittle assertion, a redundant data row, or an unnecessary browser run when that resolves the problem. Keep the rest of the test if it still serves a purpose.
4. **Preserve the knowledge people use.** Before consolidating a boundary example, an incident reproducer, or an executable specification, check that the next maintainer can still find the rule and understand why the case exists.
5. **Match verification effort to the consequence of being wrong.** Inspection may settle whether two identical rows are interchangeable. Replacing the only upgrade test for a populated database warrants stronger evidence, such as showing that the surviving check detects a known data-loss defect.
6. **Make lost protection explicit.** If a proposed cut leaves a supported behavior unchecked, name the failure that could now escape and the saving the cut would buy. The person responsible for that behavior can decide whether to accept the risk.

**When to stop.** A review is complete when it answers the question that prompted it. Keeping every test is a valid outcome if each earns its cost. For a broader assessment, use the [test-suite quality criteria](test-suite-quality.md).

## General checklist

Start here, then use the section for the candidate’s scope and any specialist checklist that applies.

- [ ] **Retired behavior.** Find the decision that retired the feature, input format, or support promise. Check remaining entry points and existing users or stored data. An old writer may be gone while its files still need to open.
- [ ] **Duplicate evidence.** Name the surviving test. Compare its starting state, action, real dependencies, and observed result with the candidate’s. Keep a second check when it catches a distinct failure, provides needed independent verification, or gives an earlier decision useful feedback.
- [ ] **A test that can pass with the behavior broken.** Trace how its assertion could fail. An expected value computed by the same production function, an unawaited assertion, or a mock that supplies both the stimulus and the answer can produce a misleading pass. Repair the check if it is the only one intended to protect the behavior.
- [ ] **An expensive or flaky case.** Inspect a failure and identify what varied. A timing race in the product deserves a regression case. Shared fixture state or a fixed sleep may call for better isolation or waiting. If a unique test is slow, consider which decisions actually require it to run. [Luo et al., *An Empirical Analysis of Flaky Tests*](https://mir.cs.illinois.edu/marinov/publications/LuoETAL14FlakyTestsAnalysis.pdf)
- [ ] **An old regression or smoke test.** For a regression, find the original failure and see which current check would catch it. For a smoke test, identify the artifact, environment, and decision it checks. The first request against the installed release can reveal a packaging error that the same request in a source checkout never encounters.

Use overlap in coverage to find candidates. Equal coverage does little to establish that two assertions catch the same faults. Studies comparing suites of similar sizes and reductions across real build histories both found limits to using coverage or conventional reduction metrics to predict effectiveness. [Inozemtseva and Holmes](https://www.cs.ubc.ca/~rtholmes/papers/icse_2014_inozemtseva.pdf) · [Shi et al.](https://mir.cs.illinois.edu/marinov/publications/ShiETAL18TSRinReal.pdf)

### Parameterized cases and test matrices

- [ ] **Several rows within one class of inputs.** Write the distinction each row exercises. Keep examples at cutoffs, error cases, and known regressions. Collapse ordinary values when changing one to another preserves the setup, behavior, and observation.
- [ ] **Every scenario runs under every configuration.** Identify which failure depends on a browser, locale, permission, backend, or combination. Keep representative runs plus cases covering supported distinctions. Check the remaining combinations explicitly. A bug requiring three settings together can escape a matrix that covers every pair. [NIST combinatorial testing guidance](https://csrc.nist.gov/Projects/automated-combinatorial-testing-for-software/software-testing-methodology/dos-and-don-ts-of-testing)

## Unit tests

- [ ] **A test mirrors the implementation.** Look for a copied formula, a private helper tested line by line, or an expected list assembled by repeating the production steps. Keep an independent example with a known result or a property that the output must satisfy.
- [ ] **A mock records incidental calls.** Try a behavior-preserving change such as batching two reads or rearranging independent operations. Remove the expectation that rejects it. Keep expectations for consequential interactions, such as emitting one payment request even when the caller retries.
- [ ] **A wrapper test repeats its stub’s return value.** Check the wrapper’s responsibilities. If it translates an error, applies a default, changes units, or forwards a cancellation signal, keep a case that breaks when that responsibility is lost. A pass-through case with none of these distinctions is a candidate. [Google, *Unit Testing*](https://abseil.io/resources/swe-book/html/ch12.html) · [Google’s change-detector example](https://testing.googleblog.com/2015/01/testing-on-toilet-change-detector-tests.html)

## Integration tests

- [ ] **Real infrastructure repeats pure logic cases.** Identify exactly what travels across the boundary. Move a price-rule matrix into unit tests if every row sends the same kind of database write. Keep a database-backed case for storing and reading the amount at the required precision.
- [ ] **The boundary named by the test has been replaced.** Inspect which serializer, adapter, engine, or process actually runs. A mock commit confirms that the caller requested a commit. A transaction rollback test needs a store that can reveal a partial write. Rename or relocate a useful caller test and retain evidence for the real boundary.
- [ ] **Several tests exercise the same exchange.** Compare payloads, error responses, and side effects before merging them. Provider-specific ordering, constraints, retries, and transaction semantics can justify separate cases. SQLite and SQL Server, for example, can compare the same strings differently. [Microsoft, *Choosing a testing strategy*](https://learn.microsoft.com/en-us/ef/core/testing/choosing-a-testing-strategy) · [Evidence-matched test world](patterns/evidence-matched-test-world.md)

## End-to-end tests

- [ ] **A journey repeats for every business-rule input.** Mark the first action and final observable result. Move permutations to a narrower check when they follow the same assembled path. Keep at least the journeys needed to expose distinct wiring, delivery, or recovery failures.
- [ ] **A long journey rechecks unrelated features along the way.** Choose the outcome that makes this journey worth running. Remove incidental assertions or shorten setup when the omitted steps have their own evidence. Keep the steps when session state, permissions, or transitions between them can cause the failure.
- [ ] **Two journeys end on the same success screen.** Compare what actually happened. A checkout retry can display success after charging twice. Preserve a check on the recorded charge count if the ordinary checkout never exercises that retry. For rendering or navigation claims, identify the [browser evidence](browser-test-evidence.md) the remaining case observes. [Google on effective E2E tests](https://testing.googleblog.com/2016/09/testing-on-toilet-what-makes-good-end.html)

## Contract and compatibility tests

- [ ] **The test fixes every field or exact value.** Find the consumer read, published promise, or parser constraint behind each assertion. Loosen incidental fields. Keep absent-versus-null, ordering, format, or error distinctions where a supported consumer acts on them.
- [ ] **Different interactions describe the same exchange.** Consolidate provider business-rule examples when the consumer sends equivalent requests and handles the responses identically. Retain cases where the consumer takes a different action, including retries and fallbacks.
- [ ] **A client or format version looks obsolete.** Check the supported-version policy and deployed or independently distributed consumers. Retire the case when its compatibility obligation has ended. A search through the provider repository alone cannot establish that. [Pact, *Writing Consumer Tests*](https://docs.pact.io/consumer)

## Snapshot, golden-file, and visual regression tests

- [ ] **A broad snapshot obscures the intended difference.** Inspect a recent diff. If the useful question is whether an invoice shows an overdue notice, replace an entire DOM snapshot with a check on that notice. If the defect is clipping in print, retain a rendered check at the affected page size.
- [ ] **The baseline repeatedly changes with incidental data.** Stabilize clocks, IDs, fonts, or rendering environments where appropriate. Compare only the relevant region or fields. Keep the complete golden file when the whole output is the deliverable and reviewers can judge the differences.
- [ ] **Several baselines look alike today.** Ask which state or environment would make them diverge. Keep a narrow viewport that can clip controls even when the current image looks identical. Try a representative break and inspect the surviving comparison. [Jest snapshot testing](https://jestjs.io/docs/snapshot-testing) · [Playwright visual comparisons](https://playwright.dev/docs/test-snapshots)

## Migration and upgrade tests

- [ ] **An old fixture appears unreachable.** Verify supported starting versions, backups that may be restored, and import formats. Retire the fixture when those paths have all closed.
- [ ] **Several fixtures have the same schema version.** Compare the data values that drive the transformation. Preserve legacy nulls, populated relationships, and interrupted states when they take different paths. A successful upgrade of an empty database offers little evidence about data preservation.
- [ ] **Every upgrade case only checks successful exit.** Identify a post-upgrade read that exposes corruption, loss, or a wrong default. Add that observation to a representative case before removing weaker ones. If rollback or resumption is supported, exercise its particular starting state. [Microsoft, *Applying Migrations*](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying)

## Cases that need a different comparison

| When reviewing… | What can be trimmed? | What gives a case distinct value? |
| --- | --- | --- |
| Property-based or fuzz tests | Generators that exercise the same input domain and property, or equivalent saved examples. | Preserve meaningful properties and the smallest known counterexample for a past fault. Try it against the retained assertion. [Hypothesis](https://hypothesis.readthedocs.io/en/latest/tutorial/introduction.html) · [Go fuzzing](https://go.dev/doc/security/fuzz/) |
| Performance and endurance | Workloads with the same load shape, duration, threshold, and decision. | A short burst exposes saturation. A long soak can expose gradual resource exhaustion at a lower load. [Grafana k6 load-test types](https://grafana.com/docs/k6/latest/testing-guides/test-types/) |
| Resilience and recovery | Repeated fault injections with the same failure point and observable recovery. | Keep the case that shows queued work drains without loss after service returns. A check that only confirms the disruption occurred cannot establish recovery. [Principles of Chaos Engineering](https://principlesofchaos.org/) |
| Accessibility | Repeated scans of equivalent content and interaction states. | Preserve keyboard access, focus transitions, and complete tasks that need different observations or human evaluation. [W3C evaluation methodology](https://www.w3.org/TR/WCAG-EM/) |
| Authorization | Duplicate checks of one permission rule at the same enforcement point. | Check the actor, action, and resource owner. Denying an administrative action and denying access to another customer’s record protect different boundaries. [OWASP authorization regression testing](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Regression_Testing_Cheat_Sheet.html) |
| Architecture | Assertions on filenames or source strings superseded by a compiler, linter, or dependency rule. | Verify that the retained rule rejects the forbidden dependency across the intended modules. [ArchUnit user guide](https://www.archunit.org/userguide/html/000_Index.html) |
| Characterization or acceptance | Legacy observations superseded by an explicit behavior decision, or repeated scenarios illustrating the same agreed rule. | Keep an observation that protects a relied-on legacy behavior and an example its owners use to agree on a rule. Verify who depends on each. [Feathers on characterization testing](https://michaelfeathers.silvrback.com/characterization-testing) · [Cucumber on rules and examples](https://cucumber.io/docs/gherkin/reference/) |

## Verify a cut

Suppose a refund is available through day 14. Four tests with otherwise identical setups check days 5, 8, 14, and 15. Days 5 and 8 are ordinary approvals. Day 14 protects the final eligible day, and day 15 protects the first ineligible day. Remove day 8. In an isolated checkout, move the cutoff to 13 and check that day 14 fails. Try 15 and check that day 15 fails. Restore the intended cutoff and run the retained cases together. If day 8 also uses a different payment method with a distinct settlement rule, investigate that distinction before removing it.

For a real cut, use the original defect, a small reversible change, or a known-bad fixture when the overlap is uncertain. Check that the retained test fails for the intended reason and passes once correct behavior is restored. For a retired obligation, point to the support or product decision that ended it. Remove fixtures, baselines, and setup that lost their last user, then run the affected suite through its usual entry point.

A review finding should let a maintainer locate the candidate, see the proposed action, and inspect the surviving evidence, retirement decision, or explicit acceptance of a gap. If the outcome depends on an unknown consumer, an unexplained failure, or an untried replacement, record that open question. If the cut was meant to save CI time, compare like runs after the change.

## Evidence for a pruning PR

- **Measured benefit.** Name who bears the cost, when they incur it, and the unit the cut improves. Six fewer database resets per run is a verifiable saving. A claim about faster PR feedback also needs a measurement on the path that determines completion time.
- **Reproducible comparison.** Give the base and candidate revisions, commands, workload, and relevant runner or cache conditions. For a timing claim, alternate comparable runs and report sample count, median, and spread. For maintenance effort, replay a representative edit and count the expectations or baselines it touches. Label inconclusive differences.
- **Retained protection.** Name the failure, the boundary where it appears, and the surviving check or retirement decision. Show how you verified that conclusion and report the final checks on the candidate. Identify any open question or accepted loss of protection.
- **Post-merge follow-up.** Say where to check the predicted saving on comparable runs or future edits. Record any restored test or missed regression attributable to the cut. Where verification itself was expensive, include the observed cost so the next reviewer can judge the payback.

## Track suite speed and runner usage

Use existing CI history to answer two weekly questions. How long did developers wait for a test verdict? How much runner time did those verdicts consume? Parallel shards can finish sooner individually while another shard still determines when developers can proceed.

| Weekly measure | Calculation |
| --- | --- |
| Time to a passing test verdict | For comparable passing first attempts, measure from workflow creation until the last required test check finishes. Report median, p90, sample count, and which shard finished last. Record its queue time when available. |
| Runner-minutes per tested revision | Sum execution seconds across the test jobs and divide by 60. Include setup, retries, and work consumed before cancellation. Divide by the count of distinct tested head revisions. Show the total minutes, revision count, and retry share alongside the ratio. |
| Concentration of work | Rank the three test jobs or shards consuming the most minutes. Give their execution counts and the affected target’s actual executions and cache hits where observable. A job containing compilation and tests consumes time for both. Label its scope. |
| Billed usage | Split raw runner-minutes by operating system and runner class. Where billing access permits, report the repository’s billed usage and net Actions spend for the period, with the scope of included workflows. GitHub rounds billable time per job, and the rate depends on the runner. [GitHub job execution time](https://docs.github.com/en/actions/how-tos/monitor-workflows/view-job-execution-time) · [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) |

Record the date window, workflow, required test jobs, and links or query used. Compare PR, main, and scheduled runs separately. Count each executed job attempt once, including jobs in reusable workflows. For skipped jobs count zero execution time. Report missing timestamps, inaccessible billing, or unknown cache status as unavailable. Flag small samples and changes in runner class, cache policy, or sharding that affect comparison.

**Choosing and verifying a cut.** For the candidate target, use the preceding 28 days to count actual executions and how often its shard finished last. In the PR, give the affected target and shard, frequency, and retained protection. When timing the change, alternate base and head on the same runner class, workload, and cache condition. Give the median paired difference, spread, and number of pairs. If all the evidence establishes is fewer operations, report suite speedup and billed savings as “not established.”

**Estimating payback.** Multiply the credible seconds saved per job execution by comparable executions per week and divide by 60 for estimated weekly runner-minutes saved. For example, a measured 12 seconds across 100 uncached executions per week projects to 20 runner-minutes per week. Record extra hosted minutes spent benchmarking and retrying the PR. At 40 extra runner-minutes, that example takes about two weeks to recover its verification cost.

**After merge.** In the next weekly review, compare the affected shard and the overall test verdict with the recorded pre-merge baseline. Include the number of comparable runs and any changes to workload or CI configuration. Carry the observation forward if too few comparable runs have finished. Record any lost detection alongside the observed savings.
