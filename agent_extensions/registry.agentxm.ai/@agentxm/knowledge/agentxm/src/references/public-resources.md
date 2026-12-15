---
type: Reference
description:
  Canonical public sites, the AXM setup guide, installers, schemas, CLI help
  topics, repositories, standards, official accounts, and contact.
tags: [links, resources, schemas, docs, accounts, reference]
status: stable
stale_after: 2027-02-06
generated:
  by: openai/codex
  at: 2026-12-14T19:18:01Z
---

# Public resources

## Sites and entry points

- [agentxm.ai](https://agentxm.ai) — registry web app.
- [axm.sh](https://axm.sh) — CLI site. The agent-readable
  [setup guide](https://axm.sh/setup.md) covers installation, upgrades and
  workspace initialization with `axm init`. Native installers are available at
  `install.sh`, `install.ps1` and `install.cmd`.
- Package distributions:
  [`axm.sh` on npm](https://www.npmjs.com/package/axm.sh), Homebrew tap
  `agentxm/tap/axm`.

## Contracts and schemas

- [Workspace settings](https://axm.sh/schemas/settings.schema.json) and
  [lockfile](https://axm.sh/schemas/axm-lock.schema.json) schemas. Manifest
  schemas at `https://axm.sh/schemas/<name>.schema.json` use `agent-extensions`,
  `skill`, `mcp`, `subagent`, `rule`, `hook`, `knowledge` and `pack`.
- The [CLI output schema](https://axm.sh/schemas/machine-output.schema.json)
  describes command results. Use `axm schema init` for workspace initialization
  in your installed version.
- The registry REST API is self-describing via OpenAPI at registry.agentxm.ai.

## CLI help

`axm help` topics are the system of record for CLI behavior — including
`getting-started`, `basic-usage`, `authoring`, `workspace-state`,
`machine-output`, `exit-codes`, per-type topics (`skills`, `mcps`, `subagents`,
`rules`, `hooks`, `knowledge`, `packs`), and `package-extensions`.

## Source and standards

- CLI source: [github.com/agentxm/axm](https://github.com/agentxm/axm), licensed
  under the [Functional Source License](https://fsl.software) (see also
  [fair.io](https://fair.io)).
- Ecosystem standards and formats: [Agent Skills](https://agentskills.io),
  [AGENTS.md](https://agents.md),
  [Model Context Protocol](https://modelcontextprotocol.io),
  [Agent Plugins](https://agent-plugins.org/),
  [Open Knowledge Format 0.2](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md),
  [Package URL](https://www.packageurl.org/docs/purl/introduction), and
  [VERS](https://www.packageurl.org/docs/vers/introduction).

## Official accounts and contact

- GitHub: [github.com/agentxm](https://github.com/agentxm)
- LinkedIn:
  [linkedin.com/company/agentxm](https://www.linkedin.com/company/agentxm)
- X: [x.com/agentxm_ai](https://x.com/agentxm_ai)
- Help: [agentxm.ai/support](https://agentxm.ai/support)
