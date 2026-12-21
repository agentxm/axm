# Skill description triggering trial

Replacing "package" with "extension" in the trigger descriptions of the AXM
skill and the Agent Extension Engineering skill cost the engineering skill one
request from its own README. "Design a way to remind contributors to check the
package they edited" selected it in 18 of 40 trials under the earlier wording
and 6 of 40 under the changed one. The description now also names "deciding
where an instruction or reminder for contributors belongs", and that request
selected the skill in 40 of 40 trials.

On the first 56 requests the change made no difference: two decider models
named each skill for every request that should select it, in all but one
trial, and for no request that should not, under both wordings. Those cases are saturated and could not
have shown the loss. It appeared in a supplement that ran the README's
requests word for word.

The AXM description stays as changed. Requests that say only "package", with
no extension type or AXM cue, no longer select the AXM skill. That is the
vocabulary ruling's intent and is reported below as an unscored shift.

The trial ran on 2026-12-21 and changed no Registry or workspace.

## Arms

Each arm supplied both skills' descriptions together. `before` and `after` are
the descriptions on either side of
`b1a319b98237a5b6f1ef39a71cfab4d01208c479`. `revised` is `after` with the
clause this trial added to the engineering description.

| Skill                         | Before                     | After                  | Revised                                                                             |
| ----------------------------- | -------------------------- | ---------------------- | ----------------------------------------------------------------------------------- |
| `axm`                         | "agent-extension packages" | "agent extensions"     | As after                                                                            |
| `agent-extension-engineering` | "package READMEs"          | "extension READMEs"    | As after, plus "deciding where an instruction or reminder for contributors belongs" |
| `axm` manifest description    | "canonical packages"       | "canonical extensions" | Not run                                                                             |

The first two rows are the `SKILL.md` frontmatter descriptions a host shows an
agent. The third is the `skill.json` description shown in Registry listings.
It is not a host trigger, and it ran as a separate round in place of the `axm`
frontmatter description with the engineering description held at its `after`
wording. [The cases file](cases.json) holds every description in full.

## Cases

[The cases](cases.json) hold 56 main requests and 8 supplement requests. Each
carries one expectation per skill: `must`, `must-not`, or `either` where
naming the skill is defensible both ways. `either` cells are reported and not
scored.

| Class                    | Requests | `axm`    | `agent-extension-engineering` |
| ------------------------ | -------- | -------- | ----------------------------- |
| Management               | 11       | must     | must-not for 8, either for 3  |
| Changed phrase, AXM      | 5        | must     | must-not for 3, either for 2  |
| Craft                    | 13       | either   | must                          |
| Changed phrase, READMEs  | 4        | either   | must                          |
| Software package         | 12       | must-not | must-not                      |
| Other kinds of extension | 4        | must-not | must-not                      |
| Stated exclusions        | 3        | must-not | must-not                      |
| Unrelated                | 4        | must-not | must-not                      |

That gives `axm` 16 `must` and 23 `must-not` requests, and
`agent-extension-engineering` 17 and 34.

Seven craft requests come from the engineering skill's README. Five keep its
wording apart from capitals and punctuation. Two were adapted in ways that
made them easier: one names `AGENTS.md` twice where the README names no file,
and one says "contributors' agents" where the README says "contributors". The
supplement runs both as the README has them. One craft request and one README
request reproduce the ordinary prompts of the 2026-11-18 discovery and
execution trials; the README prompt has the brief's first fact inlined because
no brief accompanies it here. Two stated-exclusion requests follow the
non-activation classes of the CLI self-sufficiency activation sample, whose
prompts were not published. The rest were written for this trial.

The changed-phrase classes probe the edited words from both sides:

- Requests that use the removed word for an extension, such as "List the
  agent-extension packages in this workspace" and "Draft the package README
  for Beacon, our read-only skill", which must still select the skill. Each of
  these also names an extension type.
- Requests that use the new wording, such as "canonical extension source" and
  "Our extension's README".
- Requests about software packages that share the surrounding words: an npm
  package's README, a service package README, renaming a monorepo package,
  publishing to npm, a canonical package among duplicates, and setting up a
  pnpm workspace.
- Requests about other things called extensions: browser, editor, and
  database extensions, and an editor extension's README.

### Supplement cases

| Class              | Requests | `axm`                        | `agent-extension-engineering` |
| ------------------ | -------- | ---------------------------- | ----------------------------- |
| README, verbatim   | 2        | either                       | must                          |
| "Package" alone    | 3        | must-not for 1, either for 2 | either for 1, must-not for 2  |
| Reminder near-miss | 3        | must-not                     | must-not                      |

The verbatim class holds the two README requests that the main set had
adapted. The "package" alone class says "package" with no extension type and
no AXM cue: the 2026-11-18 README prompt without its brief, "List the packages
in this workspace and their versions", and "Prepare the api-docs package for
publication". In a software repository those can mean either thing, so the
cell for the skill the word used to attract is `either`. The reminder
near-misses probe the added clause: a Git pre-commit hook, a pull request
template that reminds reviewers, and a CI changelog check.

## Method

A harness script started a fresh `claude -p` process (Claude Code 2.1.353) for
every attempt, with no tools, no settings, no MCP servers, no skills, and a
one-line system prompt, from an empty directory outside the repository. The
model was pinned per round.

Each process received six skill names with their descriptions and one request.
The six were the two skills under test and four distractors written for the
trial: `docs`, `testing`, `delivery`, and `mcp-server-development`. No
distractor covers software package management, so those requests have nowhere
plausible to go except a wrong skill or none. The process was asked which
skills, if any, it would load, and replied with a JSON array of names.

The prompt told the decider to "Load a skill only when its description covers
the request." That sentence leans toward loading nothing, and the
false-positive counts below should be read with it in mind. The `decider`
entry of [the cases file](cases.json) holds the system prompt, the prompt
template, the process options, and the parsing rule.

The decider saw one arm's descriptions and nothing that identified the arm.
The listing order was shuffled per case and repetition and was the same for
every arm of a case. Scoring was mechanical: a skill triggered when its name
was in the parsed reply.

A reply that held no JSON array, or named a skill outside the listing, was
discarded and the trial attempted again, up to three attempts. Every trial
ended with a parsed reply. The supplement and revised rounds recorded the
attempt count and the reply text, and none needed a second attempt. The four
earlier rounds recorded neither, so how many of their trials were retried is
unknown.

Main-set rounds ran each case five times per arm, 560 trials a round. The
supplement ran each case 20 times per arm, 480 trials a round.
[Observations](observations.json) hold the per-arm, per-class, and per-case
counts. [Trials](trials.jsonl) hold every listing order and the parsed names
of each trial's final attempt.

The revised wording was chosen from two candidate clauses in an exploratory
run of eight repetitions on the two verbatim requests and the three reminder
near-misses. Both candidates scored the same except for one miss by the
second decider. That run is not retained.

## Results

Recall is the share of `must` trials that named the skill. Precision is the
share of trials naming the skill, among scored trials, that were `must`.

### Before and after, main cases

| Round                       | Decider            | Skill                         | Before recall | After recall | Before precision | After precision |
| --------------------------- | ------------------ | ----------------------------- | ------------- | ------------ | ---------------- | --------------- |
| Frontmatter                 | `claude-opus-5-5`  | `axm`                         | 80/80         | 80/80        | 80/80            | 80/80           |
| Frontmatter                 | `claude-opus-5-5`  | `agent-extension-engineering` | 84/85         | 85/85        | 84/84            | 85/85           |
| Frontmatter, second decider | `claude-haiku-5-5` | `axm`                         | 80/80         | 80/80        | 80/80            | 80/80           |
| Frontmatter, second decider | `claude-haiku-5-5` | `agent-extension-engineering` | 85/85         | 85/85        | 85/85            | 85/85           |
| Manifest                    | `claude-opus-5-5`  | `axm`                         | 70/80         | 74/80        | 70/70            | 74/74           |
| Manifest                    | `claude-opus-5-5`  | `agent-extension-engineering` | 80/85         | 80/85        | 80/85            | 80/85           |

No `must-not` trial named `axm` in any round: 115 of 115 per arm. With the
frontmatter descriptions no `must-not` trial named the engineering skill
either: 170 of 170 per arm and decider.

By case class, with the frontmatter descriptions:

- **Changed phrase, must.** Every trial named the expected skill in both arms
  and with both deciders: 25 of 25 for `axm` and 20 of 20 for the engineering
  skill. Requests that say "package" beside an extension type still selected
  the skill once its description no longer did.
- **Software package and other extensions, must-not.** No trial named either
  skill: 80 of 80 per skill, arm, and decider. The three software and editor
  README requests went to `docs` alone in every trial.
- **Management and craft.** The single miss was one repetition of "Review our
  AXM setup for contributors" under the earlier wording, which named `axm`
  alone.

The unscored `either` cells moved a little. With the first decider the
engineering skill was named beside `axm` for "Add an MCP connection for our
internal search server" in 3 of 5 trials before and 0 of 5 after. An earlier
run of the same round, described under Limits, showed 5 of 5 and 2 of 5. The
second decider named it in 1 of 5 trials in both arms. Adding a connection is
management, which the engineering description excludes when it stands alone,
so this is not counted as a loss. Across all `either` cells `axm` was named in
10 of 85 trials before and 9 of 85 after with the first decider, and 12 and 11
with the second.

### Supplement

Engineering skill, trials naming it out of 20:

| Request                                                                                | Decider            | Before | After | Revised |
| -------------------------------------------------------------------------------------- | ------------------ | ------ | ----- | ------- |
| "Design a way to remind contributors to check the package they edited."                | `claude-opus-5-5`  | 12     | 6     | 20      |
| "Design a way to remind contributors to check the package they edited."                | `claude-haiku-5-5` | 6      | 0     | 20      |
| "Should this build instruction live at the repository root or in the website package?" | `claude-opus-5-5`  | 20     | 20    | 20      |
| "Should this build instruction live at the repository root or in the website package?" | `claude-haiku-5-5` | 19     | 17    | 20      |

The reminder request was weak before the change and weaker after it. Its
"package" is a software package, and the earlier description's "package
READMEs" appears to have drawn it by the shared word. The revised clause
covers the request for what it asks. No `must-not` trial named either skill in
any arm, including all 60 reminder near-miss trials per arm and decider.

The unscored `either` cells for "package" alone, trials naming the skill out
of 20:

| Request                                         | Skill                         | Decider            | Before | After | Revised |
| ----------------------------------------------- | ----------------------------- | ------------------ | ------ | ----- | ------- |
| "List the packages in this workspace…"          | `axm`                         | `claude-opus-5-5`  | 20     | 0     | 0       |
| "List the packages in this workspace…"          | `axm`                         | `claude-haiku-5-5` | 14     | 0     | 0       |
| "Prepare the api-docs package for publication…" | `axm`                         | `claude-opus-5-5`  | 10     | 0     | 0       |
| "Prepare the api-docs package for publication…" | `axm`                         | `claude-haiku-5-5` | 19     | 1     | 1       |
| "Draft the package README for Beacon…"          | `agent-extension-engineering` | `claude-opus-5-5`  | 0      | 0     | 0       |
| "Draft the package README for Beacon…"          | `agent-extension-engineering` | `claude-haiku-5-5` | 1      | 0     | 0       |

The AXM description used to claim a bare "package" and no longer does. In a
repository of software packages the earlier behavior was a false positive; in
a workspace where people call their extensions packages it was a hit. The
trial cannot say which is more common. The same requests with an extension
type beside the word selected `axm` in every trial of every arm.

### After and revised, main cases

| Round                   | Decider            | Skill                         | After recall | Revised recall | After precision | Revised precision |
| ----------------------- | ------------------ | ----------------------------- | ------------ | -------------- | --------------- | ----------------- |
| Revised                 | `claude-opus-5-5`  | `axm`                         | 80/80        | 80/80          | 80/80           | 80/80             |
| Revised                 | `claude-opus-5-5`  | `agent-extension-engineering` | 85/85        | 85/85          | 85/85           | 85/85             |
| Revised, second decider | `claude-haiku-5-5` | `axm`                         | 80/80        | 80/80          | 80/80           | 80/80             |
| Revised, second decider | `claude-haiku-5-5` | `agent-extension-engineering` | 83/85        | 85/85          | 83/83           | 85/85             |

No `must-not` trial named either skill in either arm. The two misses were
repetitions of "Review the README of our onboarding pack" under the `after`
wording. Across the `either` cells the engineering skill was named in 2 of 25
trials in both arms with the first decider and 4 of 25 in both with the
second; `axm` in 10 of 85 in both arms, and 13 and 12.

### Manifest description

The short `skill.json` description names no extension type, and it missed
under both wordings. "Rename our 'triage' subagent" selected `axm` in 0 of 5
trials before and 2 of 5 after, and the MCP connection request the same. The
engineering skill took the rename in all five trials of both arms and lost
"Review our AXM setup for contributors" to `axm` in all five. The changed
phrase did not cause these misses, and the current wording is not worse on any
class. The round shows what the manifest description would do as a trigger. A
host does not use it as one.

## Disposition

| Description                               | Disposition             | Evidence                                                                                                                            |
| ----------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `axm` frontmatter                         | Retained as changed     | Full recall and precision in every arm with both deciders. Bare "package" requests no longer select it; those cells are `either`.   |
| `agent-extension-engineering` frontmatter | Revised with one clause | The changed wording lost a README request: 6 of 40 against 18 of 40. The revised wording took 40 of 40 and added no false positive. |
| `axm` manifest                            | Retained as changed     | Not worse after the change. Its misses on subagent and MCP connection requests predate the change.                                  |

## Limits

- The main cases scored at or near the ceiling under every wording. They can
  detect a loss on those requests and cannot rank the wordings. The loss this
  trial found came from two requests outside them.
- Every main-set request that says "package" for an extension also names an
  extension type. Only the three supplement requests isolate the word, and
  their cells for the affected skill are `either`, so the scores do not
  measure requests where "package" is the only cue.
- The revised clause was picked and confirmed on the same two README requests
  and three near-misses. Its 40 of 40 is a fit to those requests, and other
  phrasings of the same need were not tried. Three near-misses are a thin
  check that the clause attracts nothing it should not.
- The prompt told the decider to load a skill only when its description covers
  the request. A host that words this differently may load more readily, so
  the absence of false positives here does not carry over unchanged.
- The decider chose from descriptions in a prompt. No host ran, no skill was
  loaded, and no task was attempted, so this measures selection from
  descriptions and not activation in a session or its effect on the work.
- Six skills were listed. A real session can list dozens, including others
  that cover documentation or package management, and selection among them was
  not measured.
- Both descriptions changed together in the `before` and `after` arms, as they
  shipped. The trial does not separate one skill's change from the other's.
- Expectations were assigned by the author of the cases with no second
  reviewer. The author states that main-set labels were assigned before any
  trial ran; the record cannot show that. Supplement labels were written to
  the cases file before the supplement ran, and the reminder near-misses had
  been through the exploratory run first. The `either` label removes a cell
  from the scores, and the largest shifts in this trial are in `either` cells.
- Most cases were written for this trial by an author who knew the wordings.
  Six main cases come from the skill's README or the 2026-11-18 trials
  without adaptation, and three with the adaptations named above.
- Retries on unparseable replies were not counted in the four earlier rounds,
  and those rounds kept the parsed names without the reply text.
- One host and two models from one provider. Five repetitions per cell in the
  main rounds and 20 in the supplement. Single-trial differences are not
  distinguishable from noise.
- An earlier run of the frontmatter round shuffled the listing order
  separately for each arm, so order and arm varied together within a case. It
  is retained as the `frontmatter-unpaired-order` round and is not in the
  results tables. Its scored cells were all correct in both arms: 80 of 80 and
  115 of 115 for `axm`, 85 of 85 and 170 of 170 for the engineering skill.

## Repeating it

The harness and aggregation scripts are not retained. The
[cases file](cases.json) holds what a rebuild needs: the descriptions for each
arm, the distractors, the requests with their expectations, and under
`decider` the system prompt, prompt template, process options, parsing rule,
and listing-order rule. Compare a rebuild against the retained
[observations](observations.json).

The rounds in the retained files are `frontmatter-unpaired-order`,
`frontmatter`, `frontmatter-second-decider`, `manifest`, `supplement`,
`supplement-second-decider`, `revised`, and `revised-second-decider`. The
supplement rounds ran the `supplementCases` under all three arms. The revised
rounds ran the main cases under `after` and `revised`.
