---
type: Provider
title: "GitHub for AXM engineering and delivery"
description: "Repository hosting, workflow execution, and release distribution used by AXM."
status: draft
---

# GitHub for AXM engineering and delivery

## Relationship and account scope

This draft groups the configured GitHub surfaces supporting `agentxm/axm`:
repository hosting and Actions, and GitHub Releases.
The repository uses the `agentxm` namespace. The release workflow also
uses the separately permissioned Homebrew tap; its write authority must not be
inferred from repository access. Whether these surfaces share billing and
recovery administration is unverified; split this record if their maintainers
confirm independent relationship lifecycles.

## Configuration and access authorities

- [Repository](https://github.com/agentxm/axm) and its settings own access,
  protection, Actions permissions, and secret administration.
- [CI](../../.github/workflows/ci.yml),
  [release preparation](../../.github/workflows/prepare-release.yml),
  [publication](../../.github/workflows/publish.yml), and the non-blocking
  [Registry contract drift](../../.github/workflows/registry-contract-drift.yml)
  check declare configured workflows and permissions; presence does not prove
  successful use.

Workflow `GITHUB_TOKEN` permissions are job-scoped. Release preparation uses it
to push one candidate branch and open its pull request; it holds no Actions
permission and dispatches nothing. GitHub creates the pull-request workflow for
a token-created pull request in an approval-required state, so Required CI
starts only when that workflow run is approved after the prepared commit is
reviewed. Additional Registry,
release-control, and tap credentials remain symbolic references in the
[release runbook](../runbooks/release-cli.md) and workflows; no secret values
belong here. Repository owners administer those settings, but their current
membership and recovery owner are not established by the checked-in review
routes.

[Dependabot in AXM](../tools/dependabot.md) uses GitHub's native update service
and bot identity. Its configuration needs no dedicated App credential.
Repository administrators maintain dependency alerts and security-update
settings separately from the version-update configuration; the tool record
owns the activation readback and remaining verification work.

[CodeQL](../tools/codeql.md) owns the local source-analysis adoption and
verified managed configuration. GitHub supplies its scanner and alert surface;
repository settings remain the authority for access and merge protection.

CI has no `push` trigger. A successful `Verify release <sha>` run — `ci.yml`
dispatched with `verify_sha` and `release_candidate` for a merged canonical
release commit — continues into publication through `workflow_run`; it does not
depend on a second token-created event. The publication workflow also owns bounded stable recovery and explicit
bootstrap prereleases.

## Constraints and relationship gaps

Replacement or cancellation affects source collaboration, CI, release assets,
and tap automation. Public/fork PRs must retain ephemeral
runner isolation. Commercial plan, billing/budget owner, renewal/cancellation
terms, agreements, SLA references, and account recovery arrangements require
evidence from the authorized account administrators; none is inferred from
the public namespace. No live-account inspection was performed on 2026-09-11.

## Accountability, gaps, and maintenance

Documentation maintainer: [@craigsmitham](https://github.com/craigsmitham), under
the [adoption declaration](../README.md). Relationship accountability and named administrators remain gaps for the repository maintainers to resolve from GitHub account settings.

Review this record when account administration, offerings, workflow permissions, package visibility, or billing arrangements change.
