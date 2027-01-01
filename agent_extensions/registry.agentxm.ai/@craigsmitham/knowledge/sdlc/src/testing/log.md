# Log

## 2026-12-31

- Added [Rebuilding a test suite](rebuilding-a-test-suite.md) as a draft alongside the guide to pruning. The new guide uses a checkout retry to show how a faster replacement can miss a consequential regression.

## 2026-12-19

- Checked [Executable specifications](patterns/executable-specifications.md) against its 17 sources, completing the source verification outstanding since 2026-11-11. Updated the Dan North link, corrected four source titles, and brought the Iowa Student Loan account, the caution about attributing outcomes, and the scenario-outline point into line with their sources. Credited the four-layer model to Dave Farley as Sanderson does. Marked the pattern `stable`.

- Replaced the references in [Test-suite quality criteria](test-suite-quality.md) to criterion identifiers from the retired codebase review framework with plain statements of what lies outside each criterion. Restated what Goodenough and Gerhart show about tests and the absence of errors. The ten criteria are unchanged. Marked the checklist `stable`.

- Listed in `sources` the 21 works that [Pruning a test suite](pruning-a-test-suite.md) cites in its body, after checking each against the passage that cites it. Marked the guide `stable`.

## 2026-12-03

- Added weekly CI measures, pruning payback estimates, and post-merge comparisons to [Pruning a test suite](pruning-a-test-suite.md).

## 2026-12-02

- Expanded [Pruning a test suite](pruning-a-test-suite.md) with its objective, desired outcomes, six guiding principles, a stopping rule, and the evidence to include in a pruning PR.

- Renamed the [Browser test evidence](browser-test-evidence.md) reference to match its title.

- Added [Pruning a test suite](pruning-a-test-suite.md) with removal checklists and a worked example of verifying the retained refund-boundary cases.

## 2026-11-22

- Revised the testing collection around three design decisions: who owns a rule, what must run to expose a failure, and who can recover a test. Distinguished documented testing practices from the collection’s syntheses and worked illustrations.

- Connected the defect-report vocabulary with two similar receipt reports that merit different dispositions.

## 2026-11-11

- **Retirement:** Removed reading routes to the retired engineering-environment and software-construction packages.

- **Organization:** Established `foundations/` for discipline explainers; moved existing explainers and repaired discovery routes and references.

- **Retirement:** Removed installed-bundle references and reading routes to the retired software-engineering-foundations bundle. Historical provenance remains attributed.

- **Remove:** Removed references to the retired shared work-item collection.

- **Prune:** Consolidated test selection and lifecycle guidance into evidence-matched and owned-test-world patterns; retained browser evidence constraints, diagnostic records, and suite-quality criteria. Consolidated defect workflows into the model and template.

- Consolidated the former foundations guides into [Executable specifications](patterns/executable-specifications.md), established the [Testing pattern collection](patterns/index.md), and updated test-selection routes. Preserved source attribution and illustrative examples; the new pattern description is draft and has not received renewed source verification.

- Established the software-testing bundle during the discipline migration. Migrated 11 existing concepts and passages without adding domain guidance. Prior history is preserved in the [source bundle log](https://github.com/craigsmitham/agent-extensions/blob/c56a54cb5cdb2c14c0d71801709c2b38968c99dd/knowledge/product-engineering/src/log.md).
