---
type: Checklist
title: Agent Skills
description: Evaluate whether Effect preserves skill content, enforces the intended validation policy, and serves the correct files over MCP.
tags: [effect, effect-v4, agent-skills, skill-md, frontmatter, mcp, files, skill, yaml, validation, binary]
status: stable
sources:
  - id: effect-skill
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts
    title: Effect 4.2.1 Skill schema and file conversions
  - id: applied-skill
    resource: https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-content/src/content/skill-content.ts
    title: AXM metadata extraction and validation at 3ba5726 (Effect 4.2.1)
  - id: spec
    resource: https://agentskills.io/specification
    title: Agent Skills specification
  - id: effect-registration
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/Skills.test.ts
    title: Effect 4.2.1 MCP skill discovery and file tests
  - id: effect-skill-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/Skill.test.ts
    title: Effect 4.2.1 skill round-trip tests
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# Agent Skills

- [ ] Separate best-effort metadata for display from acceptance of a skill.
  Decide whether the target permits extra frontmatter fields.
  `Skill.Frontmatter` accepts additional JSON properties.[^effect-skill][^applied-skill]
- [ ] Use `Skill.fromFiles` for external file maps and
  `Schema.decodeUnknownEffect(Skill.Skill)` for external objects. Reserve
  `Skill.make` for trusted fields because validation can throw.[^effect-skill]
- [ ] Match the declared name to the skill directory in the delivered layout.
  A file map relative to that directory cannot establish its name. MCP checks
  the directory in the registered `SKILL.md` URI.[^spec][^effect-registration]
- [ ] Test missing `SKILL.md`, invalid UTF-8 in that file, malformed YAML and
  invalid metadata as typed `Cause.IllegalArgumentError` failures of
  `Skill.fromFiles`. Supporting files may contain arbitrary bytes.[^effect-skill]
- [ ] Reject unsafe supporting paths and collisions with the generated
  `SKILL.md`. Enforce [filesystem containment](filesystem.md) when materializing
  the map.[^effect-skill-tests]
- [ ] Round-trip instructions, metadata, text files and binary bytes through
  `Skill.toFiles` and `Skill.fromFiles`. Retain the original bytes when a hash
  or formatting matters because `toFiles` regenerates the frontmatter.[^effect-skill]
- [ ] Compare the manifest published by `McpServer.skill` or
  `McpServer.registerSkill` with resource reads. Test overlapping skill
  directories and a plain resource registered at a skill file's URI.
  Both conflicts should fail registration.[^effect-registration]
- [ ] When using `McpServer.visibility`, test restricted skills across listing,
  direct lookup, directory reads and resource reads.[^effect-registration]
- [ ] Treat `allowed-tools` as a request. Confirm the host requires user
  approval for the grant when consuming a skill over MCP.[^effect-skill]

See [MCP servers](mcp-servers.md) for protocol and request handling.

[^effect-skill]: [Effect 4.2.1 Skill schema and file conversions](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ai/Skill.ts).

[^applied-skill]: [AXM metadata extraction and validation at 3ba5726 (Effect 4.2.1)](https://github.com/agentxm/axm/blob/3ba57263142437b7046ef2c27ed0663a23fe31c3/packages/core/extension-content/src/content/skill-content.ts).

[^spec]: [Agent Skills specification](https://agentskills.io/specification).

[^effect-registration]: [Effect 4.2.1 MCP skill discovery and file tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/McpServer/Skills.test.ts).

[^effect-skill-tests]: [Effect 4.2.1 skill round-trip tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/ai/Skill.test.ts).
