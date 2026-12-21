# Agent Extension Engineering

Ask about one extension, the extensions you author or use together, or the
workspace setup that supplies them. “Review our AXM setup for contributors”
starts from a contributor's task and follows it to the intended host. Ask
“How should we keep shared rules current across branch switches?” to compare
workspace management policies and decide how to check the result.

```text
$agent-extension-engineering ./skills/quality
$agent-extension-engineering design a way to remind contributors to check the package they edited
```

The first request reviews the named skill for issues, opportunities to improve a
successful task, and steps that could be pruned. The review opens with a verdict and an evidence-backed coverage checklist. Each finding has a recommendation
and evidence. Choose an action in the picker or reply `inspect 1` to see the first
finding’s evidence or `apply 2` to apply just the second recommendation.

The second request recommends an extension type and a design. Install the
engineering pack to get the skill and the knowledge it uses.

```sh
axm install @agentxm/packs/agent-extension-engineering
```

| Request                                                                                                                               | What you get                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `$agent-extension-engineering`                                                                                                        | A suggested next action based on the conversation, or a few ways to start. |
| `$agent-extension-engineering create a skill that reviews release archives`                                                           | An authored draft for that job.                                            |
| `$agent-extension-engineering review ./skills/quality — focus on invocation and scope`                                                | A read-only assessment of those two aspects.                               |
| `$agent-extension-engineering revise ./skills/quality so an unknown area never falls back to the whole model`                         | A bounded change and a check of the failure case.                          |
| `$agent-extension-engineering verify ./skills/quality — do “evaluate Triage Accuracy” and its paraphrase resolve to the same factor?` | Evidence about target resolution for both requests.                        |
| `$agent-extension-engineering how should a skill handle an optional verb that is also a directory name?`                              | Applicable guidance and a worked example.                                  |

Ordinary requests also work. “Should this build instruction live at the repository
root or in the website package?” calls for guidance on scoped instructions.

## Behavioral evidence

[The 2026-12-21 description triggering trial](https://github.com/agentxm/axm/blob/6dd871978a82bad30224ad5e6cfaf52c88e6af5b/benchmarks/evidence/skill-description-triggering/README.md)
compared the skill's description before and after "package READMEs" became
"extension READMEs". A fresh process without tools chose among six skill
descriptions for each request, with two models. On 56 requests both wordings
selected the skill for the 17 that should select it, in all but one trial, and
for none of the 34 that should not, including READMEs for npm, service, and
editor-extension packages. A supplement then ran this README's requests word
for word, 20 times per wording. "Design a way to remind contributors to check
the package they edited" selected the skill in 18 of 40 trials under the
earlier wording and 6 of 40 under the changed one. The description gained the
clause "deciding where an instruction or reminder for contributors belongs",
and the request then selected the skill in 40 of 40 trials with no new false
positive. The record states that the clause was chosen and confirmed on the
same few requests.
