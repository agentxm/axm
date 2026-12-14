# AXM

AXM is the Agent Extension Manager CLI for coding agents.

<!-- axm:extension-type-list -->

AXM manages skills, MCP servers, subagents, rules, hook extensions, knowledge bundles, and packs.

<!-- /axm:extension-type-list -->

> AXM is in early alpha. Commands and contracts may change.

## Set up AXM

Ask your coding agent to check the installation and workspace.

```text
Set up AXM for this project using https://axm.sh/setup.md
```

Use Node.js ≥24.21.0 and keep optional dependencies enabled. npm selects
the AXM executable for macOS or glibc Linux (arm64 or x64) or Windows (x64).

```bash
npm install --global axm.sh
```

If the platform package is missing, reinstall the same version with optional
dependencies enabled. The launcher starts the installed executable offline.
Use the [setup guide](https://axm.sh/setup.md) to check a pin or another installer.
See `axm help environment` for macOS Keychain prompts and unattended use.

## Start

Run `axm init` for a new project or `axm init --scope user` for a personal
workspace. In a configured clone, review `axm sync --preview` before applying
`axm sync`. If setup is complete, start with discovery.

```bash
axm discover
axm install @owner/skills/example
axm list
```

Use `axm --help`, `axm <command> --help`, and `axm help` for the shipped command
and topic reference.

## Programmatic API

The experimental `axm.sh/runtime` export provides the machine-output document
schema and kind detector for JavaScript and TypeScript automation. The command
application and generated site content are not programmatic package exports.

## Source

The public source, contribution workflow, architecture, and release history live
in the [AXM repository](https://github.com/agentxm/axm).

## License

FSL-1.1-MIT © 2025-2026 AgentXM, Inc. See the
[license](https://github.com/agentxm/axm/blob/main/LICENSE).
