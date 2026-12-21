---
type: requirement-spec
id: cli_publish_existing-directory-needs-no-workspace-setup
verification:
  - name: "Process checks in publish-existing-directory-without-setup.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/publish-existing-directory-without-setup.e2e.test.ts
---

# Creators can publish an existing directory without creating an AXM workspace

## Statement

The publish command shall accept an explicit existing-directory source and separate publisher identity/version without setup or an upstream AXM manifest. Preview and publication shall leave the creator directory and scope configuration unchanged. The resulting skill shall be installable through the ordinary Registry lifecycle with its selected original metadata, supporting files, and executable modes. Repeated source-relative include and exclude flags shall override inherited Git ignores without changing the creator source.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Extension adoption](../../../axm.system.spec.md#extension-adoption)
- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/existing-directory-needs-no-workspace-setup`.

## Evidence

Process checks using example (per-change).

The built command owns first-use flags and runtime workspace resolution; a separate consumer process proves the archive can be installed.
