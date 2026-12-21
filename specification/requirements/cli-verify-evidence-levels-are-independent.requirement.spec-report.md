---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/verify/evidence-levels-are-independent.requirement.spec.md#release-verification-keeps-presence-identity-and-archive-evidence-independent"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Release verification keeps presence, identity and archive evidence independent

## Statement

For each selected release, verify shall assess presence from current Registry metadata, intended identity by comparing the recorded integrity with the caller's expectation, and archive integrity through an admitted archive read against the recorded integrity, keeping an unavailable extension, a missing version, an integrity mismatch, an unreadable archive and unavailable Registry evidence distinct, and shall verify a release named more than once only once while attributing it to every request.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

An unsuccessful check must be distinguishable from a verified result before a caller can rely on it.

### Origin

Established as `cli/verify/evidence-levels-are-independent`.

## Evidence

Platform checks using example (per-change).

The production Registry client reads a native file Registry, and over a controlled HTTP Registry admits and downloads archives through the real archive cache in an isolated user home; the compiled command and a deployed Registry need separate evidence.

The built CLI verifies releases it published through its own publish command against an independent HTTP Registry; wire contracts validate every captured document against the published schema while the Registry journal records selection, admission and download traffic.

The controlled HTTP Registry decides admission and serves bytes from fixtures, so whether a deployed Registry refuses or serves a given release is not observed here. To close this gap, process evidence against a Registry service records the same distinctions for a published release.

## Verification

- [Acceptance platform checks in evidence-levels-are-independent.test.ts](<../../packages/core/workspace-features/src/publishing/verification/evidence-levels-are-independent.test.ts>)
- [Additional process checks in verify-published-releases.e2e.test.ts](<../../apps/cli-e2e/src/verify-published-releases.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/verify/evidence-levels-are-independent.requirement.spec.md#release-verification-keeps-presence-identity-and-archive-evidence-independent>)
