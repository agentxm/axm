---
type: system-spec
specifications:
  - name: Command reference document
    defines: contracts
    source: ../apps/cli/site-content/__generated__/cli-reference/cli-reference.schema.json
    verification:
      - name: Compare released commands and schema with the registered command tree
        source: ../apps/cli/src/cli-reference-asset-reflects-command-tree.test.ts
  - name: MCP Registry server details
    defines: contracts
    source: ../packages/core/extension-model/src/unstable/mcps/upstream/server.schema.json
    verification:
      - name: Compare server details embedded in MCP manifests with the upstream schema
        source: ../packages/core/extension-model/src/unstable/mcps/manifest-schema.test.ts
---

# AXM

## Description

AXM is the Agent Extension Manager. It lets people and automation prepare extensions for AI agents, choose the versions to use, and reproduce those choices in local workspaces.

## Purpose

Help people put their expertise to work across different agents while retaining control of what each project uses, what can change, and what they share with others.

## Overview

A maintainer prepares a review checklist as a skill. A colleague wants the same checks on another agent. They inspect the proposed change, select a version and check that the skill is available to the intended agent. The author can revise the checklist independently of when each project accepts an update.

## Stakeholders

### Practitioner

The person doing the work needs to choose suitable capabilities, anticipate changes and get back to a working setup after a failure.

### Author

The person who understands a practice needs to express it, check it and keep it useful as circumstances change.

### Maintainer

The person responsible for a shared workspace needs others to reproduce its setup without taking over their unrelated work.

### Integrator

The person delegating work to automation needs unambiguous outcomes and predictable control of side effects.

## Scope

AXM manages local workspace configuration, accepted resolutions, extension content and presentation to configured agents. It supports authoring, validation, discovery, publication, acquisition, updates, removal and recovery. It makes command guidance and machine interfaces available alongside those operations.

## Out of scope

The user chooses what to adopt and whether the result fits the task. Agent vendors and operators own the agent runtime and its behavior. A correctly presented file alone cannot demonstrate that an agent read it or used it effectively. Registry services decide access and publication policy.

## Environment

People invoke AXM directly or through an agent, shell or automation process. Their operating system supplies filesystem and credential services. Projects can share configuration and recorded resolutions through version control. External sources can change or become unreachable between operations.

## Goals

### Extension adoption

People and agents can find, install, update, and remove reusable extensions across coding agents through dependable product surfaces.

### Trustworthy distribution

Publishing and acquiring extensions preserves integrity, provenance, and immutable accepted resolutions.

### Machine automation

Machine consumers can drive AgentXM surfaces non-interactively with complete, schema-backed results separated from diagnostics.

### Knowledge access

People and agents can discover concepts, commands, and contracts from the surface they are already using.

### Privacy and consent

Observation of product use stays within the documented data boundary and under the control of the person being observed.

### Dependable change process

Changes and releases land through the governed repository process with required evidence and human approval.

### Workspace intent fidelity

Workspace state always reflects explicitly expressed intent, authority, and ownership — never inference, accident, or unauthorized adoption.

### Safe repetition

Every operation is safe to repeat and safe to interrupt: reruns are no-ops, failures roll back their closure, and surviving authority converges.

### Agent interoperability

Configured extensions realize correctly and completely for every configured coding agent's native surfaces.

### Actionable diagnostics

People and agents can understand invalid workspace state and recover it through ordinary commands without a repair workflow.

### Authoring and creation

Extension authors can create, evolve, and version workspace-authored extensions with explicit authority transitions.

### Platform reach

AXM works on every supported operating system, runtime, shell, and filesystem.

## Domain strategy

### [Workspace management](domains/workspace.domain.spec.md)

**Strategic role:** Core

People can carry one deliberate choice across agents, machines and handoffs. Keeping that choice separate from observed files lets the team recover a setup without silently adopting changes.

## Concept uses

### Workspace selections

#### Description

A project records the content it accepted so another person can restore the same setup.

#### Definition

[Accepted resolution](concepts/resolution.concept.spec.md)

#### Supports

[Reproduce a working setup](jobs/align.job.spec.md)

## Provided interfaces

### Command line

Interactive users, agents and scripts choose operations through the [CLI](../apps/cli/specs/axm-cli.component.spec.md). Programs can use structured output separately from diagnostics.

#### Contracts

[Command reference schema](../apps/cli/site-content/__generated__/cli-reference/cli-reference.schema.json)

## Required interfaces

### Registry

For remote publication and acquisition AXM exchanges versioned documents and content with the selected Registry.

#### Contracts

[HTTP contract](../packages/supporting/registry-client/specs/registry-openapi.json)

### MCP Registry

An MCP manifest can embed server details. AXM follows the `ServerDetail` definition of the [2025-12-11 Registry schema](https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json) for that field. The surrounding manifest remains an AXM contract.

#### Contracts

[Upstream schema snapshot](../packages/core/extension-model/src/unstable/mcps/upstream/server.schema.json)

## Evidence

The [retirement of Agent Plugins distribution](https://github.com/agentxm/axm/commit/52b00a9a55c09bf53ce969c28691faef08e5a890) withdrew two obligations specific to that reader. Existing users can select standalone skills and configure MCP connections explicitly. An [unsupported lockfile](requirements/cli/invalid-workspace-state-gates-operations.requirement.spec.md) stops resolution before any change. Previously registered handlers may still run. Inspect and withdraw them through the host or the AXM version that installed them before replacing the old manifests. [Vendor skill discovery](requirements/skills/acquisition/plugin-skills-respect-package-layout.requirement.spec.md) and the [Hook handler protocol](../docs/architecture/extensions/hooks.md#behavioral-contracts-and-protocol-versions) have separate scopes.

- [`cli/mcps/install/selected-plugin-connections-retain-package-authority`](https://github.com/agentxm/axm/blob/1de250bf22448844f392a49c9724d40a25c32530/packages/core/workspace-features/src/lifecycle/install/mcp-connections/selected-plugin-connections-retain-package-authority.spec.ts) recorded installation and unchanged payload evidence.
- [`mcps/activation/plugin-mcps-preserve-selected-transport`](https://github.com/agentxm/axm/blob/1de250bf22448844f392a49c9724d40a25c32530/packages/core/workspace-kernel/src/agent-adapters/mcps/plugin-mcps-preserve-selected-transport.spec.ts) recorded projection and transport evidence.

The [prior disposition decisions](https://github.com/agentxm/axm/blob/35ddcd57cc2cabdb34502ccac3b68e519ce7ba44/specifications/disposition-ledger.json) record the rationale and historical evidence for the following retired identities. They remain retired.

- `cli/login/wait-timeout-preserves-authorization` superseded by [cli/login/ended-wait-preserves-authorization](requirements/cli/login/ended-wait-preserves-authorization.requirement.spec.md)
- `system/architecture/every-command-declares-interaction-capabilities` engineering-policy
- `system/architecture/feature-packages-stay-peers` engineering-policy
- `system/architecture/live-composition-stays-in-application` engineering-policy
- `system/architecture/package-dependencies-point-inward` engineering-policy
- `system/architecture/package-dependencies-stay-acyclic` engineering-policy
- `system/architecture/specification-folders-mirror-command-tree` engineering-policy
- `system/process/changes-land-through-reviewed-pull-requests` engineering-policy
- `system/process/command-inventory-routes-to-obligations` retired
- `system/process/context-inventory-routes-to-obligations` retired
- `system/process/dependency-installation-defers-cli-bin` engineering-policy
- `system/process/dual-typescript-alias-retained` engineering-policy
- `system/process/evidence-reports-match-executed-inputs` engineering-policy
- `system/process/merges-require-aggregate-verification` engineering-policy
- `system/process/release-preparation-isolates-candidate-state` engineering-policy
- `system/process/release-promotion-validates-public-validators` retired
- `system/process/stable-promotion-follows-verified-distribution` retired
- `system/process/requirement-diffs-separate-evidence-impact` engineering-policy
- `cli/token/completes-required-human-verification` retired
- `cli/token/create/submits-requested-authority` retired
- `cli/token/create/reports-uncertain-issuance` retired
- `cli/token/create/revokes-undelivered-token` retired
- `cli/token/create/raw-output-writes-only-new-token` retired
- `cli/registry-writes-complete-required-verification` retired
- `cli/unattended-verification-is-resumable` retired
- `cli/publish/authorization-resumes-the-exact-publication` retired
- `cli/install/inline-mcp-configuration-is-skipped` retired
- `cli/managed-projection-guidance-respects-authority` superseded by [cli/help/projection-guidance-names-fork-or-source](requirements/cli/help/projection-guidance-names-fork-or-source.requirement.spec.md)
- `cli/help/shared-extension-glossary` retired
