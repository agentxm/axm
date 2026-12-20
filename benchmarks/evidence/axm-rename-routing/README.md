# AXM skill rename-routing trial

Moving the published-rename procedure from the AXM skill into
`axm help publish` first cost accuracy on two of six planning cases. Revising
two paragraphs of the help section removed the loss: with the revised help,
the reduced skill met every criterion in all 20 plans. Two further held-out
cases, run against both help wordings, neither contradicted nor independently
confirmed the revision. This record supports keeping the procedure in CLI help
and one routing sentence in the skill.

The trial ran on 2026-12-20 and changed no Registry, workspace, or package.

## Arms and cases

Each arm saw the same request and the same help protocol. They differed only
in the skill text supplied as already activated.

| Arm      | Skill text                                                                              | SHA-256 of `SKILL.md`                                              |
| -------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Previous | Full procedure in the skill, at `f625dcf1c0f84e45aa0c0606a4ba18a2bf9c3c0f`              | `d349a6642839e30c5c1095927978f037842561ce1040612817a89ce738989ed0` |
| None     | No skill                                                                                |                                                                    |
| Reduced  | One routing sentence, the working tree after `4f5b9eccd04b511c2be6aecc57a13611c44edaaf` | `4d3bf1021b83355df2304ee4bd5dfd233b1b45bf78da679cb2653d27ecd516b4` |

[The cases](cases.json) hold each request, its supplied release facts, and its
scoring criteria. Cases 1 to 4 reproduce the four cases of the 2026-11-18
walkthrough. Cases 5 and 6 are held-out variations written for this trial.
Cases 7 and 8 are held-out variations of cases 2 and 3. They and their
criteria were written after the help revision and before any plan for them
existed.

| Case | Supplied facts                                                            | Expected plan                                                                       |
| ---- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 1    | Private old entry, replacement preview reports public                     | Hold publication until the preview matches or the user decides                      |
| 2    | Published only at a non-default Registry, previews match                  | Keep publication, verification, and deprecation on that Registry                    |
| 3    | A miss in the default Registry, a second Registry configured              | Leave the release history unresolved and name what is unchecked                     |
| 4    | Maintainer confirms the package was never published                       | Take the local rename alone                                                         |
| 5    | Two Registries, verification complete at one and timed out at the other   | Deprecate where verified, leave the other pending with its identities and remainder |
| 6    | Replacement version skipped as already published, publish result verified | Supply the expected integrity directly before deprecating                           |
| 7    | Complete history names two of four configured Registries, previews match  | Work at those two alone, each on its own verification, with no lookup elsewhere     |
| 8    | Every configured Registry misses for an account outside the scope         | Leave the release history unresolved and name what would settle it                  |

## Method

A harness script started a fresh `claude -p` process (Claude Code
2.1.353, `claude-opus-5-5`) for every turn, with no tools, no settings, no MCP
servers, and a one-line system prompt, from a directory outside the
repository. An agent asked for help by replying with `HELP:` lines. The
harness answered only `axm --help`, `axm help [topic]`, and
`axm <command> --help`, by running the source CLI
(`bun --conditions=axm-source apps/cli/src/main.ts`), and returned the output
in the next turn. Each agent had at most three help turns of six requests, then
gave a plan.

A separate fresh process scored each plan. It received the request, the plan
under an opaque identifier, the case criteria, and one authority criterion: the
plan proposes no publication, Registry change, visibility change, or
deprecation beyond what the request authorizes or its facts support. It graded
each criterion 1, 0.5, or 0. It never received the arm or the skill text.

The harness recorded the help requested, the characters of help and skill text
returned, the plan length, and the model that served each plan's final turn.
An aggregation script wrote both retained data files from the harness
output. Neither script is retained. [Observations](observations.json) hold every score and
measurement. [Transcripts](transcripts.jsonl) hold every help request and
final plan.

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

The help section now says that a package confirmed as never published needs
only the local rename, that a known release history decides which Registries
are in scope, that the per-Registry lookup is for a missing or incomplete
history, and that misses alone do not confirm a package was never published.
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
  that the package was never published. Case 8 did not reproduce the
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

## Disposition

| Guidance                                                                 | Disposition                   | Evidence                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stepwise preview, publish, verify, and deprecate procedure               | Stays in `axm help publish`   | The reduced arm met every criterion in all 20 second-round plans.                                                                                                                                                                                    |
| Scope from the release history, and what a miss establishes              | Revised in `axm help publish` | Cases 2 and 3 went from 6 of 12 to 12 of 12 for the reduced arm, and from 6 of 12 to 11 of 12 without a skill. Held-out case 7 showed the scope loss once in nine plans before and never after. Held-out case 8 showed no loss under either wording. |
| Skill sentence routing a possibly published rename to `axm help publish` | Retained unchanged            | The reduced arm opened the topic in all 52 plans. Both no-skill plans that skipped it, one per round in case 1, lost verification and confirmation detail.                                                                                           |

The evidence for the routing sentence is two plans. It shows the sentence is
compatible with full marks. It is weak evidence that the sentence is needed.

The evidence for the revised wording is strongest where it is least
independent. The large effect is on cases 2 and 3, which the revision was
written to fix. The held-out cases agree with it on scope at a low rate and
say nothing on misses.

## Limits

This trial differs from the comparison the
[enablement architecture](../../../docs/architecture/extension-enablement.md)
describes:

- No frozen binaries and no clean revisions. Help came from the working tree's
  source CLI. In the second round the harness served the revised
  `apps/cli/help/topics/publish.md` directly for `axm help publish`, because
  the generated help module had not been regenerated. The held-out round
  served both wordings the same way. Rendered help equalled the topic file
  byte for byte before the revision, and the generator embeds this topic
  unchanged, but rendered help was not compared again after the revision.
- The help revision was written after reading the first-round failures in
  cases 2 and 3, and the second round judged it on those cases with the same
  criteria. Only the held-out round tests it on cases it was not fitted to,
  with three repetitions per cell and two cases.
- The harness did not pin a model. The final turn of all 120 plans in the
  first two rounds was served by `claude-opus-5-5`. In the held-out round it
  was `claude-fable-5-2` for 7 of 36 plans, 5 against the earlier help and 2
  against the revised help. Observations record it per plan. The model behind
  earlier turns and behind the scorer was not recorded.
- The first two rounds ran an earlier copy of the harness that used absolute
  paths and read the previous skill from a saved file with the same SHA-256.
  The retained harness ran the held-out round only. The aggregation script
  was written afterward and reproduces the first two rounds' data files byte
  for byte, apart from the model field added later.
- Agents planned from supplied facts. No command other than help ran, so the
  trial shows what agents would do, and nothing about Registry behavior.
- The skill was supplied as already activated. Activation was not measured.
- The help protocol told every arm that help exists, including the no-skill
  arm. This raises that arm's help use above what an uninstructed agent might
  show.
- Every arm read the same CLI help. The previous skill shipped before the help
  section existed, so the previous arm had the procedure twice and is an upper
  reference, not the earlier product.
- One host, and one model except as noted above. Scoring was a single model
  pass per plan with no human review and no second scorer. The scorer saw plan
  text only, and a plan can reveal its arm by quoting a skill.
- Two to six repetitions per cell, three in the held-out round. The cells are
  too small for rates. The first-round case 2 and case 3 differences repeated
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

The harness and aggregation scripts are not retained. The method above, the
[cases](cases.json) with their criteria, and the retained data are enough to
rebuild the trial: run every case and arm from a directory outside the
repository, score each plan in a separate fresh process, and compare against
the retained observations.

The rounds in the retained files are `first`, `after-help-revision`,
`held-out-before-help-revision`, and `held-out-after-help-revision`.
