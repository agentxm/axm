# Log

## 2026-12-31

- Added [Rebuilding a test suite](testing/rebuilding-a-test-suite.md) as a draft. It covers independent reconstruction, comparing fault detection and cost, and deciding which suite to retain.

## 2026-12-19

- Reviewed the seven concepts that were still `draft` against their sources and marked all seven `stable`: [Delivering a software change](release-engineering/foundations/delivering-a-software-change.md), [Direct-to-main delivery with parallel agents](release-engineering/guides/direct-to-main-delivery.md), [Naming scheduled jobs](software-operations/naming-scheduled-jobs.md), [Reporting scheduled job outcomes](software-operations/reporting-scheduled-job-outcomes.md), [Pruning a test suite](testing/pruning-a-test-suite.md), [Test-suite quality criteria](testing/test-suite-quality.md), and [Executable specifications](testing/patterns/executable-specifications.md). The repository’s SDLC draft concept review records the findings, and the discipline logs record the corrections. No concept is now a draft.

- Marked 20 reviewed concepts `stable`: the 18 foundations explainers in the repository’s explainer alignment review, and the [evidence-matched](testing/patterns/evidence-matched-test-world.md) and [owned](testing/patterns/owned-test-world.md) test-world patterns in its pattern alignment review. Every concept now declares its status.

- Recorded `generated` for the five concepts that lacked it, from the Codex session records of the changes that wrote them.

## 2026-12-02

- Moved the testing collection from `software-testing/` to [testing/](testing/index.md). For existing concept lookups, replace the directory prefix. The browser reference also moved to [Browser test evidence](testing/browser-test-evidence.md).

## 2026-11-27

- Added a worked delivery assessment with step summaries, acceptable limits, improvement targets, and a choice of actions for each finding.

- Documented the four delivery decisions, check placement, and measures for assessing a repository’s path to production.

- Added the software engineering lifecycle explanation and organized the activity index around Spec, Design, Implement, Test, Deploy, and Operate.

- Brought the seven discipline collections into one bundle and added a shared entry point for work on a software change. Each discipline directory retains its prior log, source attributions, and concept paths.
