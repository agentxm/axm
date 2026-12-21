---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/preflight-admits-only-pending-versions.requirement.spec.md#the-authoritative-preflight-carries-only-what-the-uploads-need"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# The authoritative preflight carries only what the uploads need

## Statement

Publish shall ask the Registry to admit only the selected versions it would upload and the already published versions a publishing pack depends on, shall send no preflight when nothing remains to upload, and, when the Registry does not decide a preflight because of a retryable failure, shall report the pending versions with an exact publish command that retries only them.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

A version the Registry already has was settled as a successful skip by its presence alone, so the Registry's admission of the remaining uploads does not depend on it unless a publishing pack reads its visibility.

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)
- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/preflight-admits-only-pending-versions`.

- [`cli/publish/existing-versions-skip-before-preparation`](<cli-publish-existing-versions-skip-before-preparation.requirement.spec-report.md>)

- [`docs/architecture/commands/publish.md`](<../../docs/architecture/commands/publish.md>)

## Evidence

Platform checks using example (per-change).

Production workspace services execute over native temporary files; a controlled HTTP port stands for the Registry so the preflight request itself is observed.

## Verification

- [Platform checks in preflight-admits-only-pending-versions.test.ts](<../../packages/core/workspace-features/src/publishing/preflight/preflight-admits-only-pending-versions.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/preflight-admits-only-pending-versions.requirement.spec.md#the-authoritative-preflight-carries-only-what-the-uploads-need>)
