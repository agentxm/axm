---
type: Runbook
title: "Release the AXM CLI"
description: "Prepare, publish, inspect, and recover an authorized CLI release using exact-commit CI artifacts and the canonical publish workflow."
status: draft
applies-to:
  - ../repositories/axm.md
  - ../providers/github.md
  - ../providers/npm.md
uses-tool:
  - ../tools/nx.md
sources:
  - id: migration-source
    resource: https://github.com/agentxm/axm/blob/42ed192e796a413246266f871da31bddfd70de10/contributing/guides/releasing.md
    title: Pre-migration repository guidance
generated:
  by: codex/gpt-5
  at: 2026-09-25T13:00:00Z
---

# Release the AXM CLI

How `axm` releases are versioned, prepared, published, and checked. Use this
guide when planning a release, cutting the release commit, or checking whether a
prepared release is ready to publish.

> [Releasing](../../AGENTS.md#releasing) - release authority

## Key Resources

- [CONTRIBUTING.md](../../CONTRIBUTING.md) - contributor entry point
- [nx.json](../../nx.json) - fixed release group and tag format
- [CI workflow](../../.github/workflows/ci.yml) - validates release commits
- [Publish workflow](../../.github/workflows/publish.yml) - canonical publish
  path

---

## Applicability, authority, and completion evidence

This procedure is for an authorized release maintainer with the required GitHub,
npm, and tap permissions. It documents operations that commit, push,
publish, and change channels; a documentation task does not authorize them.
Use the exact release commit/tag as input and the canonical workflow as the
operation authority. Stop on a failed identity, authentication, integrity, or
CI gate; the recovery branches above determine the next permitted operation.

Completion is the canonical workflow's required distribution and verification
gates for the exact candidate. Preserve its workflow run, commit, tag, artifact
identities, and final summary as evidence. A superseded candidate is a separate
terminal outcome, not successful completion. An incomplete or uncertain
publication returns to the release maintainer; do not substitute manual writes
or infer atomic rollback.

## Release Model

The binding obligations are the executable process specifications for the
canonical publish workflow, exact reviewable candidate generation, and isolated
candidate state in the [specification catalog](../../specifications/catalog.md).

- Releases are published from GitHub Actions. Do not publish packages or create
  GitHub Releases manually; release rollback requires a separately authorized distribution decision.
- AXM Delivery checks pending version plans daily at 10 a.m. America/Chicago
  and batches eligible plans into one stable release. The scheduled job or an
  authorized maintainer starts preparation by dispatching
  `prepare-release.yml` with an exact current `main` commit. Do not cut or push
  a release commit from a local checkout.
- Landing the prepared commit on `main` starts no workflow. AXM Delivery, a
  scheduler outside this repository, dispatches exact-SHA release-candidate CI
  for it; no workflow here performs that dispatch, and step 4 gives the
  maintainer command. That run's full source and platform checks produce the
  artifacts used for publication. See
  [Integrate changes](integrate-changes.md) for ordinary main verification.
- Every project tagged `release:cli` is part of one fixed release group. Their
  versions must match, and publication follows package dependency order.
- That tag is the only place cohort membership is declared. Release tooling
  derives the package list, manifest paths, and publication order from it, so
  tagging a new publishable project is enough — there is no second list to
  update. A validator that judges a named commit resolves the cohort from that
  commit rather than from the current checkout.
- Pending version plans in `.nx/version-plans/*.md` and those package
  manifests are the release version source of truth.
- Release tags use the `cli-v{SEMVER}` format, for example `cli-v0.1.0`.
- `pnpm release:plan` runs with `--only-touched=false` so release planning does
  not depend on touched-file detection.

### GitHub Release asset inventory

The exact asset inventory is `EXPECTED_RELEASE_ASSETS` in
[`scripts/release-checksums.ts`](../../scripts/release-checksums.ts). It includes
native binaries, the binaries-only `SHA256SUMS` manifest, and seventeen content assets.
These include three native installers, the `setup.md` guide, the generated agent
catalog and CLI reference, and eleven JSON Schemas.

CI stages these content files as one exact-commit release-content
artifact. Publication downloads that artifact beside the five exact-commit
binaries, generates `SHA256SUMS` for the binaries only, rejects missing or
undeclared files, and applies the same immutable upload and integrity read-back
to every release asset. The content assets do not change the installers'
`SHA256SUMS` contract.

---

## Production distribution prerequisites

The canonical publisher writes exact CI assets to a dedicated Cloudflare R2
bucket using its S3 API. Configure repository variables `RELEASE_R2_ACCOUNT_ID`
and `RELEASE_R2_BUCKET`, and bucket-scoped secrets `RELEASE_R2_ACCESS_KEY_ID`
and `RELEASE_R2_SECRET_ACCESS_KEY`. The credential needs object read/write only
for that bucket. It must not be available to pull-request jobs. Provision the
bucket and the public `releases.axm.sh` domain before a stable publication;
missing configuration or failed storage reads stop preflight.

The public contract is `cli-vVERSION/<asset>` plus an immutable `release.json`
containing the commit and complete SHA-256 inventory. The publisher verifies
objects before writing `latest.txt`, a newline-terminated stable version, with
`Cache-Control: no-store`. Immutable objects use long-lived cache headers;
configure the domain to avoid caching error responses and to bypass caching
for `latest.txt`. Identical retry content is reused; different bytes fail.
Conditional writes protect both immutable objects and the latest pointer.
No background synchronization or application API participates.

The distribution boundary is recorded separately in the release summary.
A storage failure leaves the previous latest pointer usable; after a completed
R2 publication, a later npm or Homebrew failure can leave those ecosystems
behind. Recover using the same canonical tag. Native installers and CLI updates
read production distribution directly; package-manager installations still
require their provider's exact version availability. GitHub Release assets
remain an additional distribution destination.

Before activating consumers, verify a complete release on the public domain,
including `latest.txt`, its versioned manifest, binaries, checksums, and content
files. Check default and exact-version installation, and cold requests with
GitHub access blocked. Retain the workflow run and verification evidence.
The first R2 production exercise on 2026-10-06 verified the complete
[`0.41.0` manifest](https://releases.axm.sh/cli-v0.41.0/release.json), all 22 asset
hashes, cache behavior, and default and exact-version Linux installation with
downloads restricted to `releases.axm.sh`; the
[publication run](https://github.com/agentxm/axm/actions/runs/37413688101)
retains that evidence.

## Release Flow

1. Plan the version bump in the PR.

   ```bash
   pnpm release:plan
   ```

   This records the intended semver bump and changelog entry. CI enforces the
   presence of a version plan for touched release projects with
   `pnpm release:plan:check`. While the cohort remains below `1.0.0`, Nx's
   configured zero-major adjustment maps a `major` plan to the next minor
   version and a `minor` plan to the next patch version.

2. Dispatch candidate preparation for the exact current `main` commit.

   ```bash
   git fetch origin main
   source_sha="$(git rev-parse origin/main)"
   gh workflow run prepare-release.yml \
     --repo agentxm/axm \
     --ref main \
     --field source_sha="$source_sha"
   ```

   `source_sha` must be a full lowercase 40-character commit and must still equal
   `origin/main` both before generation and immediately before the candidate is
   pushed. If `main` advances, dispatch a fresh run for the new commit; do not
   update a generated release branch with a generic branch update.

   Source preparation checks that every npm cohort package already exists,
   before candidate generation. A new version of an
   existing package passes this check; a new package name requires first
   publication and canonical trusted-publisher setup. npm requires a package
   to exist before configuring its [trusted publisher](https://docs.npmjs.com/cli/v11/commands/npm-trust/#prerequisites).
   Public package metadata establishes existence, not publisher permissions.
   Failed npm reads stop preparation rather than being treated as absence.

   The workflow installs the locked workspace in its ephemeral checkout. Nx
   Release versions the fixed cohort and changelog, stamps and regenerates the
   bundled skill, then validates the exact cohort without contacting a private
   service. The workflow pushes `release/{SOURCE_SHA}/cli-v{VERSION}`, opens
   the release pull request, and records its source and candidate in the summary. GitHub creates the candidate's PR
   workflow in an approval-required state. No preparation step publishes a
   package, release, skill, or channel.

3. Review the prepared commit, then approve its PR workflow using GitHub's
   **Approve workflows to run** control or the workflow-run approval API.
   Verify that the run belongs to the exact prepared commit before approving.
   The scheduled release job has standing authority to approve this CI run
   once it verifies the bot PR, preparation run, source, and workflow. [GitHub's token behavior](https://docs.github.com/en/actions/concepts/security/github_token)
   explains the approval requirement for bot-created PRs.

   Wait for that PR's Required CI, then integrate the accepted release pull
   request. Keep its generated title exactly `release: cli-v{VERSION}` and bind
   the command to the accepted source commit.

   ```bash
   gh pr merge <number> --repo agentxm/axm --rebase \
     --match-head-commit <accepted-source-sha>
   ```

   The prepared commit has the generated release subject, and rebase integration
   lands it on `main` as `release: cli-v{VERSION}`.

4. Wait for CI and automatic publication on the rebase-merged release commit.

   Resolve the release identity from the resulting `main` commit. That release commit
   must complete the `ci.yml` workflow successfully before
   publishing. That exact run compiles and smoke-tests the native binaries,
   records each executable's target, embedded version, commit and SHA-256,
   and stages the release content. The npm job collects those five producers
   from that run, packs the fixed cohort, and compares the extracted executables
   with the producer digests. CI checks reproducibility and uploads all three
   artifact families with commit identity. The public `SHA256SUMS` covers only
   the five executables. Producer records stay inside CI. CI
   artifacts are retained for 90 days. A successful `Verify release <sha>` run continues
   automatically into `publish.yml`; the canonical release subject supplies
   the tag, and the completed run supplies the exact commit and CI run ID.

   The `Verify release <sha>` run is `ci.yml` dispatched with `verify_sha` and
   `release_candidate`. AXM Delivery dispatches it when the release commit
   lands; this repository has no workflow that does. If no such run appears,
   an authorized maintainer dispatches it for the exact release commit. Set
   `release_sha` to the full SHA of the merged release commit, not to the
   current head of `main`:

   ```bash
   release_sha="<full SHA of the merged release commit>"
   git fetch origin main
   if [ "$(git rev-parse origin/main)" = "$release_sha" ]; then
     release_ref=main
   else
     release_ref="ci-verify/$release_sha"
     git push origin "$release_sha:refs/heads/$release_ref"
   fi
   gh workflow run ci.yml \
     --repo agentxm/axm \
     --ref "$release_ref" \
     --field verify_sha="$release_sha" \
     --field release_candidate=true
   ```

   The dispatched ref's head must be the release commit, so once `main` has
   advanced past it the dispatch uses the temporary branch
   `ci-verify/<sha>` described in
   [Integrate changes](integrate-changes.md#hosted-verification). Delete that
   branch after publication completes. Once the run succeeds, publication
   needs no further operator command or public trigger.

   Non-release `main` commits cannot produce these artifact families.
   Publication accepts artifacts from a dispatched `ci.yml` run only: the
   `Verify release <sha>` run above, or a manual regeneration dispatched at the
   matching canonical `cli-v{VERSION}` tag. A manual branch run remains full
   assurance without release-grade artifacts.

5. Let GitHub Actions finish the publish.

   The `source` job runs [`resolve:release-source`](../../scripts/resolve-release-source.ts)
   to determine eligibility, mode, tag, and exact commit. That script owns the
   release-commit subject grammar and recovery lookup.
   The publication workflow validates the exact release commit and successful
   merged-revision CI run, downloads and validates its binaries, installer and
   schema content, npm tarballs, metadata, and checksums, and preflights every
   mutable distribution owner.
   The distribution preflight also rejects uninitialized npm packages before
   any output is written, except during the explicit first-package setup below.
   It then prepares an exact draft GitHub Release, whose notes are the
   version's CHANGELOG entry followed by a link to
   `https://axm.sh/blog/releases/<version>`. axm.sh answers that address with
   the version's blog post once one is published, and with this GitHub Release
   until then, so a release never waits for its post. The workflow then distributes those exact
   bytes and the Homebrew formula, and publishes the release only after
   distribution succeeds. The publish job never rebuilds or repacks stable npm
   packages. Every verification checkout is pinned to the resolved commit.
   Required evidence
   includes exact-version bash installations on Linux/macOS, PowerShell and cmd
   on Windows, clean published npm installations on Linux/macOS/Windows,
   pnpm on Linux and macOS, Yarn Classic on Linux, and Homebrew, a pinned
   pnpm project and temporary npx on macOS. Compare the installed executable's
   digest with the matching release asset after extraction. Preserve its
   execute permission and the installed name `axm` (`axm.exe` on Windows).
   Never re-sign a downloaded build to repair verification.

   Recovery uses the same workflow with the existing `release_tag`:

   ```bash
   gh workflow run publish.yml \
     --repo agentxm/axm \
     --ref main \
     --field mode=stable-recovery \
     --field release_tag=cli-v0.1.0
   ```

   Identical outputs are verified and reused; missing outputs are published;
   different content and failed existence reads stop the run. A successful or
   ambiguous write gets bounded readback; it is never repeated merely because
   public visibility is delayed. Missing tap credentials fail before preflight.

   npm publication preflights the complete cohort, then publishes in dependency
   order. Each package must have confirmed matching bytes before its consumers
   can be published. That includes all five exact-version optional packages
   before `axm.sh`. A dependency failure stops subsequent publication. An
   ambiguous response gets readback within that package's observation window.

   GitHub Release assets are preflighted, uploaded serially, then read back
   concurrently. Preflight and readback have separate 90-second budgets, and
   the readback budget starts after the last upload, so upload time does not
   consume it. An asset is read back only after the release view reports it
   `uploaded`. An uploaded asset of another size is an integrity conflict;
   otherwise its SHA-512 must match. A
   `Published content readback timed out` error names the asset, the phase
   (`preflight` or `readback`), attempts, elapsed and budgeted milliseconds,
   and the last observation (`absent`, `mismatch`, or `transient` with its
   HTTP status). Each `==>` command echo carries milliseconds since the script
   started.

   If an exact-commit CI artifact has expired or is missing, publication fails
   before writes. Regenerate it only by dispatching `ci.yml` at the release tag,
   then rerun `publish.yml` for the same tag. CI verifies the commit, versions,
   reproducibility, and packlists again. Publication rejects incomplete,
   wrong-commit, wrong-version, or hash-mismatched cohorts; it never substitutes
   another run or silently packs from the publish checkout. npm provenance
   attests the publish workflow invocation, while the cohort manifest and
   successful CI run identify the earlier producer; provenance alone does not
   claim to attest that build step.

   If a published version is defective, prefer a corrective release through
   this workflow. Exact prior versions remain downloadable. Moving GitHub's
   latest marker does not change production selection. An intentional rollback
   of R2 `latest.txt` requires separate authorization, verification of the prior
   version's complete `release.json` inventory, and an ETag-conditional write;
   routine recovery refuses downgrades. There is no automated cross-provider
   rollback, and an operator procedure for intentional pointer rollback has not
   yet been exercised.

   Stable releases and previews use one publication queue. A CI completion
   also enters the queue before GitHub evaluates job conditions. Keep
   [`queue: max`](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)
   so a later completion cannot replace a pending release. GitHub allows up
   to 100 pending runs and cancels new arrivals when the queue is full.
   npm latest and the tap are checked before publication and at their
   write boundaries. An older candidate is superseded when newer distribution
   is observed; it does not repair historical distribution or move those
   owners backward. Concurrent tap changes reject the push and require a fresh
   run.

   R2 latest, npm, Homebrew, and the draft GitHub Release assets can become
   available at different points in publication; the GitHub Release becomes
   public only after distribution completes. Public scripts and native upgrades
   discover the complete R2 release; package managers use their own metadata. An interrupted release can remain
   partly published until a rerun or superseding release. There is no atomic
   cross-service transaction, automatic rollback, or propagation deadline. The
   always-run summary distinguishes completed distribution and verification,
   incomplete attempts, and superseded candidates.

---

## Checking State

Use these commands when you need to inspect a prepared release without a helper
script:

1. Fetch the latest `origin/main`.

   ```bash
   git fetch origin main
   ```

2. Find the latest prepared release commit on `origin/main`.

   ```bash
   git log origin/main --format='%H%x09%s' --perl-regexp --grep '^release: cli-v.*$' -n 1
   ```

   The output is `<sha><tab>release: <tag>`.

3. Check CI for that commit.

   ```bash
   gh run list --repo agentxm/axm --workflow ci.yml --commit <sha> --limit 20 --json databaseId,status,conclusion,url
   ```

4. Check whether the tag exists on `origin`.

   ```bash
   git ls-remote --tags origin refs/tags/<tag>
   ```

5. Check whether the GitHub Release already exists.

   ```bash
   gh release view <tag> --repo agentxm/axm --json tagName,url,isDraft,isPrerelease,publishedAt
   ```

6. Inspect the canonical publication run for that exact commit.

   ```bash
   gh run list --repo agentxm/axm --workflow publish.yml --limit 20 \
     --json databaseId,event,status,conclusion,url
   ```

   The automatic run is a `workflow_run` event. Its source summary must name the
   exact tag, commit, and CI run; its final summary records distribution and
   verification state.

## Bootstrap prerelease

When a published CLI is unavailable or cannot execute the candidate-generation
workflow, publish a bootstrap prerelease from the exact current `main` revision:

```bash
source_sha="$(git rev-parse origin/main)"
gh workflow run publish.yml \
  --repo agentxm/axm \
  --ref main \
  --field mode=bootstrap-prerelease \
  --field source_sha="$source_sha"
```

This is an explicit exceptional mode of the canonical workflow, not a
working-tree publisher. It derives a deterministic preview version from the
workflow run and source commit, publishes the fixed cohort with provenance
under the `preview` dist-tag, and verifies an exact global installation. It
refuses a stale source revision or a preview tag that has already advanced.

## Branch preview for a consumer PR

When a consumer repository must test unreleased AXM changes before the public
PR merges, dispatch CI and then the canonical publish workflow at the exact
current public branch head:

```bash
source_ref=codex/extension-deprecation
git fetch origin "$source_ref"
source_sha="$(git rev-parse FETCH_HEAD)"
gh workflow run ci.yml --repo agentxm/axm --ref "$source_ref"
# Wait for successful CI on source_sha before publishing.
gh workflow run publish.yml \
  --repo agentxm/axm \
  --ref "$source_ref" \
  --field mode=branch-preview \
  --field source_sha="$source_sha" \
  --field source_ref="$source_ref"
```

The workflow accepts only the exact current head of the named non-main branch
and a successful CI run for that commit. Both preview modes stamp the
deterministic `preview` version before compilation. Five producers and a
separate packing job run without publication credentials. The publisher uses
the trusted tooling revision to check the source, version, package inventory
and digests, publish the immutable cohort and verify an exact global install. Pin the consumer to the resulting exact version. If the
branch advances, rerun CI and publish a new preview from the new head; an old
preview remains immutable.

## First npm package setup

Use this only when the reviewed cohort introduces package names that do not yet
exist on npm. Inspect the names and ownership through the npm account before
creating them. npm's [trusted-publisher setup](https://docs.npmjs.com/trusted-publishers/)
requires an existing package, so the first publication needs an authenticated
creation step.

For the first native npm release, check all five names in the
[platform inventory](../../packages/supporting/cli-maintenance/src/self-update/domain/platforms.json).
Confirm scope ownership, packed sizes against npm limits, and install cost for a
clean consumer. Use an authorized bootstrap preview before stable preparation.
Verify each supported architecture and check existing consumers for dependencies
on other platforms, musl, older CPUs or omitted optional dependencies. If an
existing supported configuration cannot run, hold the cutover until a compatible
build or an approved versioned transition is available. Keep the previous
working version selectable.

On a clean Mac with normal OS protections, verify the documented installer
and package paths. For the same build and architecture, compare the installed
digests, sign in to a test Registry, read account-only data and sign out across
paths. Repeat with the npm path creating the session. Record the build, CPU,
requesting application, approval count and outcome without credentials. A
Gatekeeper refusal, silent fallback or a fresh approval for ordinary same-build
reads needs investigation before claiming continuity. The disposable
[Keychain test](../../apps/cli-e2e/src/binary-keychain.e2e.test.ts) covers
unattended access, renewal, refusal and logout. Interactive acceptance and
first publication remain separate checks.

1. Create a short-lived npm credential with only the scope needed for those
   package creations and permission for authenticated CI publishing, following
   [npm's access-token instructions](https://docs.npmjs.com/creating-and-viewing-access-tokens/).
   Store it as the repository Actions secret `NPM_INITIAL_PUBLISH_TOKEN` through
   the secret interface; never place its value in a command argument or log.
2. Dispatch the canonical `publish.yml` workflow with
   `initialize_npm_packages=true`. For a partially distributed stable release,
   use `mode=stable-recovery` and its existing `release_tag`; stable recovery
   consumes the original verified CI tarballs. For package setup before candidate
   preparation, use the bootstrap-prerelease dispatch above with the additional
   flag. All source, integrity, dependency-order and verification gates still
   apply.
3. Confirm the missing packages' exact versions and integrity in the workflow's
   readback. Configure each new package's trusted publisher for GitHub
   organization `agentxm`, repository `axm`, workflow `publish.yml`, with direct
   publication enabled. Do not add an environment restriction unless the
   corresponding job declares that environment.
4. Revoke the temporary npm credential and remove `NPM_INITIAL_PUBLISH_TOKEN`
   from Actions. Continue normal preparation or exact-tag recovery with the
   initialization input disabled, and retain the completed cohort evidence.

The initialization input defaults to false and is effective only on an explicit
dispatch. `setup-node` supplies npm's registry-access configuration; Effect Config
loads the credential once as a redacted value. Only a missing package's npm
publish process receives it. Existing packages use trusted publishing, and tag
repair never receives this credential. A missing or rejected credential stops
publication; package existence alone does not establish publisher authorization.

The [first authenticated publish](https://github.com/agentxm/axm/actions/runs/49441557481/job/152199675098)
created all five native packages. The [install check](https://github.com/agentxm/axm/actions/runs/49441557481/job/152226153692)
verified the Linux binary digest, then resolved a toolchain shim outside the
checkout. Verify the launcher in the fresh npm prefix directly. Once the names
exist, keep initialization off and use trusted publishing for subsequent previews.

## Notes

- If the tag version and package manifest versions do not match, the source
  resolver rejects the run before any job with publication credentials starts.
- Candidate-generation failures leave no developer checkout to clean because
  the runner is ephemeral. The workflow summary identifies the last resolved
  source, candidate, tag, branch, and pull request state.
- A failed push creates no remote release branch. If the push succeeds but a
  later step fails, keep and inspect the named remote branch as the recoverable
  outcome; do not delete shared remote state as rollback or blindly retry over
  it.
- Candidate branch and pull-request authority comes from the job-scoped workflow
  token. A maintainer approves the prepared PR workflow using their existing
  GitHub access; preparation needs no additional credential or Actions write
  permission.
- Homebrew automation requires the `HOMEBREW_TAP_TOKEN` repository secret in
  `agentxm/axm` for authenticated formula reads during preflight and readback,
  as well as formula publication. Both distribution steps receive the same
  credential; a missing credential fails before publication starts.

## Accountability, gaps, and maintenance

Documentation maintainer: [@craigsmitham](https://github.com/craigsmitham), under
the [adoption declaration](../README.md). The authorized release maintainer performs the workflow; current publisher and incident-escalation assignments require confirmation from repository administrators.

Review this record when release entrypoints, cohort rules, publication gates, credentials, distribution channels, or recovery semantics change.

Document status does not establish execution authority or readiness of an
unverified release channel.

Migration source: [pre-migration repository guidance][migration-source].

[migration-source]: https://github.com/agentxm/axm/blob/42ed192e796a413246266f871da31bddfd70de10/contributing/guides/releasing.md
