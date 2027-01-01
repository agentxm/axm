---
type: requirement-spec
id: cli_trusted-publishing_ci-identity-becomes-one-workload-token
verification:
  - name: "Acceptance memory checks in ci-identity-becomes-one-workload-token.test.ts"
    source: ../../../../packages/supporting/registry-access/src/credentials/ci-identity-becomes-one-workload-token.test.ts
  - name: "Additional process checks in trusted-publishing.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/trusted-publishing.e2e.test.ts
---

# A GitHub Actions identity becomes one workload token for the default Registry

## Statement

When AXM runs in a GitHub Actions job that offers an ID token and no explicit token is supplied, AXM shall read anonymously until a command needs a credential for the default Registry; shall then request the ID token with that Registry's origin as its audience, refusing a redirect of that request, and exchange it at that Registry's token endpoint for a workload token with an RFC 8693 token-exchange grant; shall present the workload token only to the default Registry origin, for the rest of the invocation, and never exchange the identity for a Registry another selection names; shall exchange at most once per invocation; shall never renew a workload token the Registry rejects; and, when the identity cannot be exchanged, shall refuse as requiring authentication with guidance to grant the job the id-token permission and to register the workflow as a trusted publisher, keeping neither the job's request token nor its identity token in the refusal.

The exchange shall send exactly one `resource` parameter, the default Registry origin followed by a slash and the project owner handle from `axm.json`. Without that owner, AXM shall refuse trusted publishing before requesting an ID token and identify the missing setting. Anonymous reads and explicitly supplied credentials remain independent of that setting.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

GitHub Actions offers an ID token to a job through ACTIONS_ID_TOKEN_REQUEST_URL and ACTIONS_ID_TOKEN_REQUEST_TOKEN, answering a request carrying the request token as a bearer and an `audience` query parameter with a JSON document whose `value` is the ID token.

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/trusted-publishing/ci-identity-becomes-one-workload-token`.

- [`apps/cli/help/topics/environment.md`](../../../../apps/cli/help/topics/environment.md)

- [`apps/cli/site-content/docs/quickstart.md`](../../../../apps/cli/site-content/docs/quickstart.md)

- [`cli/credentials-stay-with-their-registry`](../credentials-stay-with-their-registry.requirement.spec.md)

## Evidence

Memory checks using example (per-change).

Only a built CLI invoked with a CI job's environment against real HTTP endpoints shows the ID token requested for the Registry audience, one exchange shared by every command layer of the invocation, and the workload token carrying a publish with no stored secret.
