---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/verify/publish-result-supplies-expectations-only.requirement.spec.md#a-publish-result-supplies-the-verified-set-and-its-expected-integrity-only"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# A publish result supplies the verified set and its expected integrity only

## Statement

When given a publish result, verify shall take the admitted publication set as its selection, each prepared archive integrity as that release's caller-supplied expectation and, when no Registry is named, the recorded Registry as the one to read, verify a release the result lists more than once only once when its entries agree, report identity as not applicable for a release the result did not prepare, carry reported status and settlement only as reported input, and refuse a document with another contract, without an admitted set, without a usable Registry or whose entries for one release disagree before any Registry request.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/publish-result-supplies-expectations-only`.

## Evidence

Memory checks using decision-table, example (per-change).

Saved documents are read from an in-memory file system and the Registry is a recording port; the production Registry client and the compiled command reading a file from disk need separate evidence.

The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.

## Open questions

Whether a publication-set item whose id disagrees with its owner, type and name should be refused is undecided.

## Verification

- [Acceptance memory checks in publish-result-supplies-expectations-only.test.ts](<../../packages/core/workspace-features/src/publishing/verification/publish-result-supplies-expectations-only.test.ts>)
- [Additional process checks in verify-published-releases.e2e.test.ts](<../../apps/cli-e2e/src/verify-published-releases.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/verify/publish-result-supplies-expectations-only.requirement.spec.md#a-publish-result-supplies-the-verified-set-and-its-expected-integrity-only>)
