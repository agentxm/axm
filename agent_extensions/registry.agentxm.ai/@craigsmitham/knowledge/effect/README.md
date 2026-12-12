# Effect v4 checklists

These 29 design and review checklists cover TypeScript targeting Effect 4.2.1
or later in the 4.x line. Install the standalone bundle in the workspace
where you want to consult them.

```sh
axm install @craigsmitham/knowledge/effect
```

If AXM prompts for project setup, select the agents that should discover the
bundle and enable instruction syncing to give them its lookup route. For
command-line lookup alone, you can leave the agent selection empty.

When reviewing a connection that must close even if a fiber is interrupted,
open the resource safety checklist. Use it to identify who owns the
connection and how its finalizer runs.

```sh
axm knowledge concepts get '@craigsmitham/knowledge/effect#resource-safety'
```

When designing a reusable domain module, start with
[Module APIs and exports](src/module-apis.md). Check the supported imports
and the types callers infer in direct and piped calls.

For a command that launches a program, review [CLI](src/cli.md) for parsing
and output, then [Child processes](src/child-processes.md) for termination
and pipe handling. For a skill served over MCP, pair [Agent Skills](src/agent-skills.md)
with [MCP servers](src/mcp-servers.md).

Browse the [bundle index](src/index.md) for other topics. The
[Effect pack](https://github.com/craigsmitham/agent-extensions/tree/main/packs/effect)
adds a workspace rule requiring Effect v4 for TypeScript applications and scripts.
