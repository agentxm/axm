# AXM Agent Skill

The official AXM Agent Skill helps coding agents manage every AXM extension
type while keeping lifecycle work separate from semantic authoring and
underlying software implementation. It resolves canonical extensions, workspace
state, agent projections, composition, installation, distribution, and
lifecycle operations for skills, subagents, MCP connections, rules, hooks,
Knowledge bundles, and packs.

Use it when you want an agent to create, find, configure, install, update,
publish, disable, remove, or otherwise manage an extension. Do not use it merely
to perform an installed extension's normal task or to implement and debug MCP
server software. AXM can configure how agents connect to that server; ordinary
software engineering owns the server itself.

## Install

```sh
axm install @agentxm/skills/axm
```

The skill is also bundled with the AXM CLI so a compatible copy is available
for workspace setup and recovery.

## Example

> Create a skill that audits API documentation, keep its source canonical under
> AXM, and prepare the extension for publication.

AXM resolves extension and lifecycle state, then routes basic authoring through
CLI help. The optional `@agentxm/packs/agent-extension-engineering` collection
adds deeper design and review guidance; ordinary use does not require it.

## License

FSL-1.1-MIT. See the package [license](LICENSE) or the
[canonical repository terms](https://github.com/agentxm/axm/blob/main/LICENSE).

Shared definitions live in the authoritative
[Agent Extension Glossary](https://github.com/agentxm/axm/blob/main/knowledge/agent-extension-engineering/src/glossary.md)
in the engineering knowledge bundle.

## Behavioral evidence

[The 2026-10-30 baseline and candidate exercises](https://github.com/agentxm/axm/blob/b9198b243059008a44ee71f98c1f334ba1395dae/skills/axm/evals/2026-10-30/README.md)
retain synthetic authoring artifacts, planning responses, consulted-source
hashes, and limits.

[CLI self-sufficiency evidence](https://github.com/agentxm/axm/blob/7d3f44dba337a5a0ab9fbf2787da35b77f8a1e7b/benchmarks/evidence/cli-self-sufficiency/README.md)
records the built-output comparison, task and activation evaluations, and the
instruction-by-instruction disposition behind the reduced skill. The CLI owns
operational discovery and results; the skill retains request recognition and
boundaries for conversation and direct editing.

That disposition predates the published-rename guidance. `axm help publish` now
owns the rename, verification, and deprecation procedure. The skill keeps one
sentence that routes to it, holds the old entry's visibility unless the user
authorized a change, and asks for unchecked Registries to be reported.

[A 2026-11-18 rename planning walkthrough](https://github.com/agentxm/axm/blob/b2a8c76fbaf9e241813514c74fe8341c80bcb4c0/skills/axe/evals/2026-11-18/review-follow-up.md)
ran against an earlier wording of the full procedure in the skill. It used
supplied release facts and changed no Registry. Four cases passed:

- A private old entry with a public preview held publication.
- A matching preview on a non-default Registry kept publication, deprecation,
  and verification on that Registry.
- A miss in the default Registry alone left the release history unresolved.
- A confirmed unpublished identity took the local rename.

[The rename-routing trial](https://github.com/agentxm/axm/blob/6dd871978a82bad30224ad5e6cfaf52c88e6af5b/benchmarks/evidence/axm-rename-routing/README.md)
of 2026-12-20 and 2026-12-21 repeated those cases and eight held-out
variations with the previous skill, no skill, and the routing sentence. Each
arm planned from supplied facts with access to CLI help alone, and a separate
scorer graded the plans without the arm. The routing sentence first lost
ground on the non-default Registry and default-miss cases. The cause was in
the help section, which was revised. With the revised help the routing
sentence met every criterion in all 20 plans of the repeated round. Six
held-out cases then ran five times per arm on one pinned model. The routing
sentence met every criterion in 26 of 30 plans, the previous skill in 30, and
no skill in 17. Two of the four losses were plans that did not say two
Registries proceed independently. The help section now says so, and no plan
lost that criterion in the repeat. The record states what the remaining
single-plan losses do and do not show, how to run the retained harness, and
how the trial falls short of a frozen-binary comparison.

[The 2026-12-21 description triggering trial](https://github.com/agentxm/axm/blob/6dd871978a82bad30224ad5e6cfaf52c88e6af5b/benchmarks/evidence/skill-description-triggering/README.md)
compared the skill's description before and after "agent-extension packages"
became "agent extensions". A fresh process without tools chose among six
skill descriptions for each of 56 requests, five times per wording, with two
models. Both wordings selected the skill for all 16 requests that should
select it, including ones that say "package" beside an extension type, and for
none of the 23 that should not, including npm, monorepo, and editor-extension
requests. In a supplement, "List the packages in this workspace and their
versions", which names no extension type, selected the skill in 34 of 40
trials under the earlier wording and in none under the current one. The record
treats such requests as ambiguous and does not score them.
It also states that the main cases are too easy to rank the wordings, and that
the shorter manifest description misses subagent and MCP connection requests
under either wording.
