---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/publish/existing-directory-needs-no-workspace-setup.requirement.spec.md#creators-can-publish-an-existing-directory-without-creating-an-axm-workspace"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Creators can publish an existing directory without creating an AXM workspace

## Statement

The publish command shall accept an explicit existing-directory source and separate publisher identity/version without setup or an upstream AXM manifest. Preview and publication shall leave the creator directory and scope configuration unchanged. The resulting skill shall be installable through the ordinary Registry lifecycle with its selected original metadata, supporting files, and executable modes. Repeated source-relative include and exclude flags shall override inherited Git ignores without changing the creator source.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

## Supports

- [Extension adoption](<../goals.md#extension-adoption>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/existing-directory-needs-no-workspace-setup`.

## Evidence

Process checks using example (per-change).

The built command owns first-use flags and runtime workspace resolution; a separate consumer process proves the archive can be installed.

## Verification

- [Process checks in publish-existing-directory-without-setup.e2e.test.ts](<../../apps/cli-e2e/src/publish-existing-directory-without-setup.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/publish/existing-directory-needs-no-workspace-setup.requirement.spec.md#creators-can-publish-an-existing-directory-without-creating-an-axm-workspace>)
