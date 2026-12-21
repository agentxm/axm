---
type: feature-spec
---

# Reconcile a workspace

## Description

Check or restore the agreed workspace state.

## Purpose

Help a team reproduce its setup while preserving local work.

## Supports

- [Less setup drift](../jobs/align.job.spec.md#less-setup-drift)
- [Less unapproved change](../jobs/govern.job.spec.md#less-unapproved-change)

## Groups

- [A sync check reports whether managed output needs updating](../requirements/cli/sync/check-reports-convergence.requirement.spec.md)
- [Sync never changes configuration and never advances a satisfying resolution](../requirements/cli/sync/preserves-configuration-and-resolutions.requirement.spec.md)
- [Sync preserves content outside declaration or ownership authority](../requirements/cli/sync/preserves-unowned-agent-content.requirement.spec.md)
- [Sync realizes desired additions and removes what desired state no longer includes](../requirements/cli/sync/realizes-desired-state.requirement.spec.md)
