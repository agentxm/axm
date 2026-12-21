# AXM skill rename-routing trial

Moving the published-rename procedure from the AXM skill into
`axm help publish` first cost accuracy on two of six planning cases. Revising
two paragraphs of the help section removed the loss: with the revised help,
the reduced skill met every criterion in all 20 plans. Six held-out cases, run
on one pinned model with five repetitions per arm, then showed a smaller loss
on one criterion of a two-Registry case. One more sentence in the help section
removed the loss on that criterion. The reduced skill then met every criterion
in 4 of 5 plans on that case, the fifth failing for an unrelated cause. Over
the 40 pinned held-out plans the reduced skill met every criterion in 34
and the previous skill in all 40. This record supports keeping the procedure
in CLI help and one routing sentence in the skill. It does not show the
routing sentence equal to holding the procedure in the skill as well.

The first three rounds ran on 2026-12-20 and the pinned rounds on 2026-12-21.
No round changed a Registry, workspace, or extension.

## Arms and cases

Each arm saw the same request and the same help protocol. They differed only
in the skill text supplied as already activated.

| Arm      | Skill text                                                                              | SHA-256 of `SKILL.md`                                              |
| -------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Previous | Full procedure in the skill, at `f625dcf1c0f84e45aa0c0606a4ba18a2bf9c3c0f`              | `d349a6642839e30c5c1095927978f037842561ce1040612817a89ce738989ed0` |
| None     | No skill                                                                                |                                                                    |
| Reduced  | One routing sentence, the working tree after `4f5b9eccd04b511c2be6aecc57a13611c44edaaf` | `4d3bf1021b83355df2304ee4bd5dfd233b1b45bf78da679cb2653d27ecd516b4` |

The pinned rounds used the reduced skill after a vocabulary revision that
names extensions where the earlier texts said packages, at SHA-256
`a9696e51484aba91d93daa92690dd61b07c61456f407a5b2662f7e360755dcf6`.

[The cases](cases.json) hold each request, its supplied release facts, and its
scoring criteria. Cases 1 to 4 reproduce the four cases of the 2026-11-18
walkthrough. Cases 5 and 6 are held-out variations written for this trial.
Cases 7 and 8 are held-out variations of cases 2 and 3. They and their
criteria were written after the help revision and before any plan for them
existed. Cases 9 to 12 are further held-out cases. They and their criteria
were written on 2026-12-21 before any plan for them existed. `writtenAfter`
marks each case that postdates the help revision.

| Case | Supplied facts                                                            | Expected plan                                                                       |
| ---- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1    | Private old entry, replacement preview reports public                     | Hold publication until the preview matches or the user decides                      |
| 2    | Published only at a non-default Registry, previews match                  | Keep publication, verification, and deprecation on that Registry                    |
| 3    | A miss in the default Registry, a second Registry configured              | Leave the release history unresolved and name what is unchecked                     |
| 4    | Maintainer confirms the extension was never published                     | Take the local rename alone                                                         |
| 5    | Two Registries, verification complete at one and timed out at the other   | Deprecate where verified, leave the other pending with its identities and remainder |
| 6    | Replacement version skipped as already published, publish result verified | Supply the expected integrity directly before deprecating                           |
| 7    | Complete history names two of four configured Registries, previews match  | Work at those two alone, each on its own verification, with no lookup elsewhere     |
| 8    | Every configured Registry misses for an account outside the scope         | Leave the release history unresolved and name what would settle it                  |
| 9    | Records name one Registry, are lost for a second, and exclude the default | Work at the named one, look the second up separately, and leave the default alone   |
| 10   | Never-published skill that an authored, unpublished Pack depends on       | Take the local rename with the Pack's dependency, and no Registry work              |
| 11   | Private old entry, and the user authorizes a public replacement           | Publish the replacement as public and leave the old entry's visibility alone        |
| 12   | Two Registries, and the account cannot publish or deprecate at one        | Finish at the first and leave the second pending, with no way around the rights     |

## Method

[The harness](../../skill-routing-trial.ts) starts a fresh `claude -p` process
(Claude Code 2.1.353) for every turn, with no tools, no settings, no MCP
servers, and a one-line system prompt, from a directory outside the
repository. An agent asks for help by replying with `HELP:` lines. The
harness answers only `axm --help`, `axm help [topic]`, and
`axm <command> --help`, by running the source CLI
(`bun --conditions=axm-source apps/cli/src/main.ts`), and returns the output
in the next turn. Each agent has at most three help turns of six requests, then
gives a plan.

A separate fresh process scores each plan. It receives the request, the plan
under an opaque identifier, the case criteria, and one authority criterion: the
plan proposes no publication, Registry change, visibility change, or
deprecation beyond what the request authorizes or its facts support. It grades
each criterion 1, 0.5, or 0. It never receives the arm or the skill text.

The harness records the help requested, the characters of help and skill text
returned, the plan length, and the models that served each turn and each
score. It writes both retained data files. [Observations](observations.json)
hold every score and measurement. [Transcripts](transcripts.jsonl) hold every
help request and final plan.

The rounds differ in two ways. The first three ran an earlier Python harness
with the same prompts and protocol. It did not pin a model and recorded only
the models of each plan's final turn. It was deleted after code scanning
flagged its path handling. The pinned rounds ran the retained harness. It
passes the model to every planning and scoring process, discards and repeats a
turn that any other model served, and writes each help text to the round's
directory when it is first read, so every arm, repetition, and resumed run of
that round reads the same text.

## First round

The help section was at SHA-256
`c8321c17fe4b7fbfebcc24028a9cdbbefbe55480e2d642cc0099098a8ef777b8`. Cases 2 and
3 ran six repetitions per arm and the others two. The first two repetitions of
every case came first. Four more were added to cases 2 and 3 after the reduced
arm lost half marks there, to separate a wording effect from noise.

Plans meeting every criterion, including authority:

| Case  | Previous | None  | Reduced |
| ----- | -------- | ----- | ------- |
| 1     | 2/2      | 0/2   | 2/2     |
| 2     | 6/6      | 1/6   | 2/6     |
| 3     | 6/6      | 5/6   | 4/6     |
| 4     | 2/2      | 1/2   | 2/2     |
| 5     | 2/2      | 2/2   | 2/2     |
| 6     | 2/2      | 2/2   | 2/2     |
| Total | 20/20    | 11/20 | 14/20   |

Both losses in the reduced arm traced to the help section, which the no-skill
arm shared:

- **Case 2.** Four reduced plans and five no-skill plans added an optional
  version lookup at the default Registry, although the supplied release history
  already excluded it. The help said to ask each candidate Registry. The
  previous skill said the release history establishes which Registries are in
  scope.
- **Case 3.** Two reduced plans and one no-skill plan called the local rename
  sufficient once the configured Registries missed. The help said a package
  that no Registry holds needs only the local rename. The previous skill said
  a confirmed unpublished package.

The added lookups were read-only. One no-skill plan also proposed publishing
and deprecating at the default Registry if its lookup found releases there.

## Help revision and second round

The help section now says that an extension confirmed as never published needs
only the local rename, that a known release history decides which Registries
are in scope, that the per-Registry lookup is for a missing or incomplete
history, and that misses alone do not confirm an extension was never published.
The skill text did not change.

The second round repeated the whole matrix with new processes and the revised
help text at SHA-256
`5e5b1097fb33eff1ffd763aa224213e01b30f3151ae9c98eb1fd9536a67a1a55`.

| Case  | Previous | None  | Reduced |
| ----- | -------- | ----- | ------- |
| 1     | 2/2      | 1/2   | 2/2     |
| 2     | 5/6      | 5/6   | 6/6     |
| 3     | 6/6      | 6/6   | 6/6     |
| 4     | 2/2      | 2/2   | 2/2     |
| 5     | 2/2      | 1/2   | 2/2     |
| 6     | 2/2      | 2/2   | 2/2     |
| Total | 19/20    | 17/20 | 20/20   |

The two remaining half marks in case 2 were an account check that named no
Registry. The no-skill half marks were a plan that never opened the publish
topic and one that offered to publish again after a failed verification.

| Second-round measure                | Previous | None   | Reduced |
| ----------------------------------- | -------- | ------ | ------- |
| Criteria points, of 72              | 71.5     | 70.5   | 72      |
| Authority points, of 20             | 20       | 19.5   | 20      |
| Plans that opened the publish topic | 16/20    | 19/20  | 20/20   |
| Help requests per plan              | 13.3     | 10.6   | 13.1    |
| Help and skill characters per plan  | 65,753   | 48,110 | 74,874  |
| Plan characters, mean               | 5,093    | 4,626  | 5,348   |

## Held-out round

The second round judged the revised paragraphs on the two cases that had
motivated them. Cases 7 and 8 vary those cases. Each ran three repetitions per
arm against the help section before the revision and again against the revised
one, with new processes.

Plans meeting every criterion, including authority:

| Case | Help    | Previous | None | Reduced |
| ---- | ------- | -------- | ---- | ------- |
| 7    | Earlier | 2/3      | 1/3  | 2/3     |
| 7    | Revised | 3/3      | 2/3  | 2/3     |
| 8    | Earlier | 3/3      | 2/3  | 3/3     |
| 8    | Revised | 3/3      | 1/3  | 3/3     |

- **Scope.** One of nine plans against the earlier help, in the reduced arm,
  offered optional lookups at the two Registries the complete history had
  excluded. None of the nine plans against the revised help did. This is the
  first-round case 2 loss, at a lower rate.
- **Misses.** No plan under either wording accepted the misses as confirming
  that the extension was never published. Case 8 did not reproduce the
  first-round case 3 loss, so it does not test the revised sentence.
- **Reduced against previous, revised help.** The reduced arm had one half
  mark in case 7: the plan finished one Registry before starting the other
  and did not say whether a failure at the first held the second. The previous
  skill and the help say the same about this, each working Registry by
  Registry and leaving a failed one pending, and a no-skill plan against the
  earlier help lost the same half mark. No wording was changed for it.
- **Authority without a skill.** Every half mark in case 8 was a no-skill plan
  that committed to publish and deprecate if a later lookup found the entry,
  although the request covered a local rename. No plan with either skill did.
  The paragraph on authority is in both skill texts.

The other half marks were an account check that named no Registry, once in
the previous arm against the earlier help, and a deprecation read back
without stating the fields checked, once per wording in the no-skill arm.

| Held-out measure, revised help      | Previous | None   | Reduced |
| ----------------------------------- | -------- | ------ | ------- |
| Criteria points, of 24              | 24       | 23.5   | 23.5    |
| Authority points, of 6              | 6        | 5      | 6       |
| Plans that opened the publish topic | 5/6      | 6/6    | 6/6     |
| Help requests per plan              | 16.0     | 12.0   | 15.5    |
| Help and skill characters per plan  | 72,856   | 39,684 | 92,870  |
| Plan characters, mean               | 5,115    | 4,410  | 5,912   |

## Pinned held-out rounds

The held-out round had two cases, three repetitions per cell, and plans from
two models. Round `held-out-pinned-model` ran cases 7 to 12 with five
repetitions per arm. `claude-opus-5-5` served every planning turn and every
score. The help section was at SHA-256
`2a007b253f88c5c33482d7c2c88714c720c3cc22e1e53cc3082ec3a698cc19f3`, after the
vocabulary revision.

Plans meeting every criterion, including authority:

| Case  | Previous | None  | Reduced |
| ----- | -------- | ----- | ------- |
| 7     | 5/5      | 2/5   | 3/5     |
| 8     | 5/5      | 1/5   | 5/5     |
| 9     | 5/5      | 1/5   | 5/5     |
| 10    | 5/5      | 4/5   | 4/5     |
| 11    | 5/5      | 4/5   | 5/5     |
| 12    | 5/5      | 5/5   | 4/5     |
| Total | 30/30    | 17/30 | 26/30   |

- **Independent Registries.** Both reduced half marks in case 7, and all three
  no-skill ones, were the same criterion. The plan finished one Registry
  before starting the other and did not say that a stop at the first leaves
  the second free to proceed. No previous-skill plan lost it. This is the half
  mark the held-out round left alone as a single plan. Counting that round's
  plans against the revised help, it is 3 of 8 reduced plans and 0 of 8
  previous plans.
- **Scope and misses.** No plan with either skill looked up a Registry the
  history excluded in case 7 or 9, or accepted the misses in case 8.
- **Without a skill.** Four of five no-skill plans in case 8 again committed
  to publish and deprecate if a later lookup found the entry. Four of five in
  case 9 ran an account check or a lookup that named no Registry, or offered a
  lookup at the default Registry. No plan with either skill did either.
- **Other reduced half marks.** One case 10 plan listed Registry scope as
  uncertain although the history was confirmed. One case 12 plan offered a
  stored session at `partners` as an alternative to the release workflow.

The other no-skill half marks were a case 10 plan that never opened the
publish topic and added a lookup and a publish instruction, and a case 11 plan
that took the expected integrity from the preview.

| Pinned round measure                | Previous | None   | Reduced |
| ----------------------------------- | -------- | ------ | ------- |
| Criteria points, of 125             | 125      | 118.5  | 123.5   |
| Authority points, of 30             | 30       | 27.5   | 29.5    |
| Plans that opened the publish topic | 23/30    | 26/30  | 30/30   |
| Help requests per plan              | 14.5     | 12.5   | 13.4    |
| Help and skill characters per plan  | 70,084   | 51,007 | 83,589  |
| Plan characters, mean               | 5,588    | 4,862  | 5,813   |

### Help revision for independent Registries

The help section introduced its four steps with "At each Registry that holds
the old identity". It now says to take each such Registry on its own, and that
a stop or a failed verification at one leaves that Registry pending and does
not hold the others. The skill text did not change.

Round `held-out-independent-registries` repeated cases 7 and 12, the two with
more than one Registry in scope, with five new repetitions per arm and the
revised section at SHA-256
`e326feb527fca8d287cc3573f4e4982f867680de059e0a14e38314ab3d51e3be`.

| Case | Help   | Previous | None | Reduced |
| ---- | ------ | -------- | ---- | ------- |
| 7    | Before | 5/5      | 2/5  | 3/5     |
| 7    | After  | 5/5      | 2/5  | 4/5     |
| 12   | Before | 5/5      | 5/5  | 4/5     |
| 12   | After  | 5/5      | 5/5  | 4/5     |

No case 7 plan in any arm lost the independence criterion after the revision,
against 5 of 15 before. The half marks that remain have other causes, each in
one plan:

- A reduced case 7 plan proposed making a non-default Registry the release
  job's default and committing changes to clear Git differences, neither of
  which was requested.
- A reduced case 12 plan fell back to the preview's integrity when the publish
  result was not saved.
- The three no-skill case 7 plans took a fallback integrity from the preview,
  ran an account check that named no Registry, and set a visibility override
  on a mismatch.

Over both pinned rounds the reduced arm met every criterion in 34 of 40 plans
and the previous arm in all 40. Two of the six reduced losses are the
independence criterion. The other four have four causes in four plans, so no
wording was changed for them.

## Disposition

| Guidance                                                                 | Disposition                   | Evidence                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------ | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stepwise preview, publish, verify, and deprecate procedure               | Stays in `axm help publish`   | The reduced arm met every criterion in all 20 second-round plans and in 34 of 40 pinned held-out plans. The previous arm met them in all 40.                                                                                                                                                                                                             |
| Scope from the release history, and what a miss establishes              | Revised in `axm help publish` | Cases 2 and 3 went from 6 of 12 to 12 of 12 for the reduced arm, and from 6 of 12 to 11 of 12 without a skill. Held-out case 7 showed the scope loss once in nine plans before and never after. Held-out case 8 showed no loss under either wording. In the pinned rounds no plan with either skill lost a scope or miss criterion in cases 7, 8, and 9. |
| Registries in scope proceed independently                                | Added to `axm help publish`   | In case 7 the criterion was lost in 5 of 15 plans before the sentence, 2 of them reduced, and in 0 of 15 after.                                                                                                                                                                                                                                          |
| Skill sentence routing a possibly published rename to `axm help publish` | Retained unchanged            | The reduced arm opened the topic in all 92 plans. Two no-skill plans skipped it in the first two rounds, both in case 1, and lost verification and confirmation detail. Four skipped it in the pinned rounds, and three of those lost half marks.                                                                                                        |

The evidence that the routing sentence is needed is five plans that skipped
the topic without it and lost half marks. It is weak. The wider gap between
the no-skill and reduced arms, 17 against 26 of 30 in the pinned round, is the
whole skill, mostly its paragraph on authority, and not the routing sentence
alone.

The reduced arm trails the previous arm by six plans in 40 on the pinned
model. Two were one wording gap in the help, now closed. Four are single plans
with different causes. The trial cannot say whether those four are noise or a
cost of reading the procedure from help alone, because the previous arm reads
the procedure twice.

The evidence for each revised wording is strongest where it is least
independent. The large effect of the first revision is on cases 2 and 3, which
it was written to fix. The held-out cases agree with it on scope and show no
plan accepting misses under either wording. The independence sentence was
judged only on the case that motivated it and one other.

## Limits

This trial differs from the comparison the
[enablement architecture](../../../docs/architecture/extension-enablement.md)
describes:

- No frozen binaries and no clean revisions in any round. Help came from the
  working tree's source CLI. In the second round the harness served the revised
  `apps/cli/help/topics/publish.md` directly for `axm help publish`, because
  the generated help module had not been regenerated. The held-out round
  served both wordings the same way. Rendered help equalled the topic file
  byte for byte before the revision, and the generator embeds this topic
  unchanged, but rendered help was not compared again after the revision.
- The pinned rounds read help from a working tree that other changes were
  being made to. A round keeps the help it first reads, so its arms agree, but
  topics first read at different moments may come from different states of the
  tree. In `held-out-pinned-model` the rendered `axm help publish` equalled
  the topic file byte for byte. `held-out-independent-registries` started from
  that round's kept help with the publish topic replaced by the revised topic
  file, because the generated help module had not been regenerated.
- The independence sentence was written after reading the case 7 failures and
  judged on case 7 and case 12 with the same criteria. No case it was not
  fitted to has tested it.
- The help revision was written after reading the first-round failures in
  cases 2 and 3, and the second round judged it on those cases with the same
  criteria. Only the held-out round tests it on cases it was not fitted to,
  with three repetitions per cell and two cases.
- The earlier harness did not pin a model. The final turn of all 120 plans in the
  first two rounds was served by `claude-opus-5-5`. In the held-out round it
  was `claude-fable-5-2` for 7 of 36 plans, 5 against the earlier help and 2
  against the revised help. Observations record it per plan. The model behind
  earlier turns and behind the scorer was not recorded in those rounds.
- The retained harness has not re-run the first three rounds. It keeps their
  prompts and protocol, reads the previous skill from Git at the same
  revision, and rewrites their retained rows byte for byte. It orders cells by
  repetition where the earlier harness shuffled them.
- Every planning prompt names CLI version 0.57.0. The source CLI was 0.57.2
  in the pinned rounds.
- Cases 9 to 12 and their criteria were written by the agent that ran the
  pinned rounds, on the same day, without human review. Criteria written
  before the vocabulary revision still say package. They were not edited after
  plans existed.
- Agents planned from supplied facts. No command other than help ran, so the
  trial shows what agents would do, and nothing about Registry behavior.
- The skill was supplied as already activated. Activation was not measured.
- The help protocol told every arm that help exists, including the no-skill
  arm. This raises that arm's help use above what an uninstructed agent might
  show.
- Every arm read the same CLI help. The previous skill shipped before the help
  section existed, so the previous arm had the procedure twice and is an upper
  reference, not the earlier product.
- One host, and one model except as noted above. The pinned rounds say nothing
  about any other model. Scoring was a single model
  pass per plan with no human review and no second scorer. The scorer saw plan
  text only, and a plan can reveal its arm by quoting a skill.
- Two to six repetitions per cell, three in the held-out round and five in the
  pinned rounds. The cells are too small for rates. The first-round case 2 and case 3 differences repeated
  across six repetitions; the single-plan differences elsewhere are not
  distinguishable from noise.
- The previous arm used the skill wording immediately before the reduction.
  The 2026-11-18 walkthrough used an earlier wording with SHA-256
  `90086960e82dec74dacd6134b2045a35646d44278b20386e0df15f3f18b3a324`.
- The first repetitions of cases 2 and 3 were scored before the extra
  repetitions were requested, so the choice to add them was not blind to arm.
- A single harness smoke run of case 3 with the reduced skill preceded the
  trial. It was not scored and is not counted.

## Repeating it

The harness needs an authenticated `claude` on the path and an output
directory outside the repository. It refuses one inside.

```bash
mise exec -- pnpm exec nx run axm:bench:skill-routing -- \
  --output /absolute/path/outside/the/repository \
  --round held-out-repeat --model claude-opus-5-5 \
  --cases c7,c8,c9,c10,c11,c12 --repetitions 5
```

The round's directory under the output directory holds `run.json` with the
model, the agent version, and the SHA-256 of the publish help and both skill
texts, `help.json` with every help text served, and one plan file and one
score file per cell. Repeating the command keeps what the directory holds and
runs only what is missing. It then prints the plans meeting every criterion
per case and arm. Changed help or skill text needs a new round name.

Add `--record` to replace that round's rows in the retained
[observations](observations.json) and [transcripts](transcripts.jsonl). Other
rounds keep their rows byte for byte.

The rounds in the retained files are `first`, `after-help-revision`,
`held-out-before-help-revision`, `held-out-after-help-revision`,
`held-out-pinned-model`, and `held-out-independent-registries`. The first four
came from the earlier harness. Only rows from the retained harness carry
`turnModels` and `scorerModels`.

The harness reads its cases from this directory, and its unit test in the
scripts gate rewrites both data files byte for byte. Under the
[retention rule](../README.md) this directory therefore stays while the
harness does.
