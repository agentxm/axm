---
type: feature-spec
---

# Publish an authored revision

## Description

Review a release and distribute it under its owner’s identity.

## Purpose

Help others obtain a revision the author can identify and stand behind.

## Supports

- [Unambiguous revisions](../jobs/equip.job.spec.md#unambiguous-revisions)

## Groups

- [Publish preview reports the admitted publication set without distributing anything](../requirements/cli/publish/preview-is-pure.requirement.spec.md)
- [Configured publication refuses extensions the workspace does not author](../requirements/cli/publish/requires-established-authorship.requirement.spec.md)
- [One failed publish preflight blocks the whole selection](../requirements/cli/publish/preflight-blocks-the-whole-selection.requirement.spec.md)
- [Prepared publication refuses changed bytes or file-selection policy](../requirements/cli/publish/prepared-distribution-is-revalidated.requirement.spec.md)
