---
type: Checklist
title: Agent Skills
description: Evaluate whether Effect preserves skill content, enforces the intended validation policy, and serves the correct files over MCP.
tags: [effect, effect-v4, agent-skills, skill-md, frontmatter, mcp, files]
status: stable
sources:
  - id: effect-skill
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts
    title: Effect 4.2.1 Skill schema and file conversions
  - id: effect-skill-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/Skill.test.ts
    title: Effect 4.2.1 skill round-trip tests
  - id: effect-registration
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/Skills.test.ts
    title: Effect 4.2.1 MCP skill discovery and file tests
  - id: applied-skill
    resource: https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/extension-content/src/content/skill-content.ts
    title: AXM metadata extraction and validation at b634b79 (Effect 4.2.1)
generated: { by: codex/gpt-6, at: 2026-12-12T03:21:33Z }
---

# Agent Skills

- [ ] Separate best-effort metadata for display from acceptance of a skill.
  Decide whether the target permits extra frontmatter fields.
  `Skill.Frontmatter` accepts additional JSON
  properties.[^effect-skill][^applied-skill]
- [ ] Use `Skill.fromFiles` from `effect/ai/Skill` for external bundles and
  an effectful schema decoder for external objects. Reserve `Skill.make` for
  trusted fields because validation can throw.[^effect-skill]
- [ ] Check the declared name against the enclosing directory when the target
  requires a match. A relative file map alone cannot establish the directory
  name.
- [ ] Test missing `SKILL.md`, invalid UTF-8, malformed YAML, and invalid
  metadata through the typed failure channel.
- [ ] Reject unsafe supporting paths and collisions with the generated
  `SKILL.md`. Enforce [filesystem containment](filesystem.md) when materializing
  the map.[^effect-skill-tests]
- [ ] Round-trip instructions, metadata, text files, and binary bytes through
  `Skill.toFiles` and `Skill.fromFiles`. Retain the source bytes separately if
  formatting or content hashes must survive.
- [ ] Verify that `McpServer.skill` or `McpServer.registerSkill` exposes the
  intended skill URI, manifest, and file bytes. Compare discovery with actual
  resource reads.[^effect-registration]
- [ ] Treat `allowed-tools` as a request. Verify the host applies its own
  approval policy when consuming a skill delivered over MCP.

## Resources

- [Effect 4.2.1 Skill schema and file conversions](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts)
- [Effect 4.2.1 skill round-trip tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/Skill.test.ts)
- [Effect 4.2.1 MCP skill discovery and file tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/Skills.test.ts)
- [AXM metadata extraction and validation at b634b79 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/b634b79688ab377ee00f0a12be3f5e89e7603c97/packages/core/extension-content/src/content/skill-content.ts)

For authoring conventions, consult `@agentxm/knowledge/agent-extension-engineering`
and the [Agent Skills specification](https://agentskills.io/specification).
See [MCP servers](mcp-servers.md) for protocol and request handling.

[^effect-skill]: Effect 4.2.1 Skill schema and file conversions.

[^effect-skill-tests]: Effect 4.2.1 skill round-trip tests.

[^effect-registration]: Effect 4.2.1 MCP skill discovery and file tests.

[^applied-skill]: AXM metadata extraction and validation at b634b79 (Effect 4.2.1).
