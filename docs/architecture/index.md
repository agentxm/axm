# AXM architecture

Navigation for the accepted product and system architecture of AXM.

## Requirements

- [AXM system specification](../../specification/axm.system.spec-report.md) — accepted product intent and verification procedures
- [Decisions](decisions/index.md) — rationale, alternatives and consequences

## Foundations

- [Agent extension enablement architecture](extension-enablement.md) —
  responsibilities, boundaries, and shared principles for the surfaces that
  enable humans and agents to discover, use, and engineer agent extensions
- [Overview](overview.md) — AXM's purpose, responsibilities, state model, and
  major system elements
- [Package architecture](package-architecture.md) — package responsibilities
  by strategic domain and technical role, permitted dependencies, public
  package APIs, and the Nx conventions that enforce them
- [Glossary](glossary.md) — recurring AXM terms for extension authority,
  manifests, sources, authoritative lock state, workspaces, scopes, canonical
  extension content, ownership units, contributor sets, managed outputs, and
  unowned content
- [Principles](principles.md) — command ownership, recovery, content authority,
  change scope, overrides, and verification

## Commands

- [Command architecture](commands/index.md) — responsibility boundaries across
  lifecycle, authoring, workspace configuration, inspection, lint, sync,
  output, terminal design, interaction, and type-specific commands

## Extensions

- [Extension architecture](extensions/index.md) — the common extension contract
  and the architectural differences among extension types and agent-specific
  content

## Workspace

- [Workspace architecture](workspace/index.md) — desired state, current state,
  configured agents, instruction files, sources, artifacts, authority,
  ownership, and safe execution

## System-wide

- [Telemetry](system-wide/telemetry.md) — CLI observation, local control,
  privacy boundaries, bounded failure reports, preview, and separation from
  Registry request logging
- [Change an AXM specification](../../contributing/guides/specifications.md) — review, source ownership and verification
