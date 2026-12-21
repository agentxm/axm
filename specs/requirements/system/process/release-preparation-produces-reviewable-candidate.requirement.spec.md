---
type: requirement-spec
id: system_process_release-preparation-produces-reviewable-candidate
verification:
  - name: "Repository checks in release-preparation-produces-reviewable-candidate.test.ts"
    source: ../../../../scripts/release-preparation-produces-reviewable-candidate.test.ts
---

# Release preparation produces an exact reviewable candidate

## Statement

An explicitly dispatched GitHub Actions preparation shall bind an exact current main revision, generate all version-derived release content and validate the candidate without contacting a private service, and open a reviewable candidate pull request on a branch specific to that source revision and release tag whose exact commit receives Required CI without applying a publication.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

Repository Actions policy permits the preparation job's contents and pull-request permissions, and a release maintainer can approve the prepared PR workflow.

## Supports

- [Dependable change process](../../../axm.system.spec.md#dependable-change-process)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/release-preparation-produces-reviewable-candidate`.

- Supersedes `system/process/release-preparation-validates-production-gates`.

## Evidence

Repository checks using example, contract (per-change).

The committed preparation workflow, source resolver, candidate orchestration, and approved PR workflow declare the ordering, provenance, and verification path without requiring a developer checkout.

**test: axm:test (scripts/release-preparation-produces-reviewable-candidate.test.ts)**. Checks explicit preparation dispatch, exact-source and stale-main guards, private-service independence, version-derived skill and CLI-reference generation order, reviewable pull-request creation, and the declared PR verification path for the candidate commit.

**test: axm:test (scripts/repository-task-interface.test.ts)**. Checks that local release-preparation orchestration has no root alias and that source resolution and candidate generation are fresh internal targets owned by the Actions workflow.
