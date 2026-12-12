import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

/** Fields requested from gh run list. The REST response uses different keys. */
const GitHubRun = Schema.Struct({
  databaseId: Schema.Number,
  event: Schema.String,
  headSha: Schema.String,
  number: Schema.Number,
  status: Schema.String,
  conclusion: Schema.NullOr(Schema.String),
  url: Schema.String,
  workflowName: Schema.String,
});
type GitHubRun = typeof GitHubRun.Type;

export type VerifiedGitHubRun = GitHubRun & { readonly attempt: number };

const decodeListedRun = Schema.decodeUnknownOption(GitHubRun);
const decodeRunDetails = Schema.decodeUnknownOption(
  Schema.Struct({
    run_number: GitHubRun.fields.number,
    status: GitHubRun.fields.status,
    conclusion: GitHubRun.fields.conclusion,
    html_url: GitHubRun.fields.url,
    name: GitHubRun.fields.workflowName,
  }),
);

const Artifact = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  digest: Schema.String.check(Schema.isPattern(/^sha256:/u)),
});
const decodeArtifact = Schema.decodeUnknownOption(
  Schema.Struct({
    ...Artifact.fields,
    expired: Schema.Literal(false),
    workflow_run: Schema.Struct({
      id: GitHubRun.fields.databaseId,
      head_sha: GitHubRun.fields.headSha,
    }),
  }),
);

const isRecord = (value: unknown): value is Record<PropertyKey, unknown> =>
  value != null && typeof value === "object";

/** Keep readable runs in listing order. Invalid JSON or a non-list response throws. */
export const parseGitHubRuns = (value: string): ReadonlyArray<GitHubRun> => {
  const parsed: unknown = JSON.parse(value);
  if (!Array.isArray(parsed)) throw new Error("Unexpected gh run list response.");
  return parsed.flatMap((item: unknown) => Option.toArray(decodeListedRun(item)));
};

/** Require a successful eligible producer matching the listing. Any mismatch throws. */
export const validateCiRunDetails = (value: unknown, expected: GitHubRun): VerifiedGitHubRun => {
  if (!isRecord(value)) throw new Error("Unexpected GitHub Actions run response.");
  const attempt = Reflect.get(value, "run_attempt");
  if (
    Reflect.get(value, "id") !== expected.databaseId ||
    Reflect.get(value, "head_sha") !== expected.headSha ||
    Reflect.get(value, "path") !== ".github/workflows/ci.yml" ||
    Reflect.get(value, "status") !== "completed" ||
    Reflect.get(value, "conclusion") !== "success" ||
    Reflect.get(value, "event") !== expected.event ||
    typeof attempt !== "number" ||
    !Number.isInteger(attempt) ||
    attempt < 1
  )
    throw new Error(`CI run provenance does not match its selected producer: ${expected.url}`);
  if (expected.event !== "push" && expected.event !== "workflow_dispatch")
    throw new Error(`CI run event ${expected.event} is not an eligible release producer.`);
  return { ...expected, attempt };
};

/** Bind a REST run to a known workflow invocation. Invalid or mismatched evidence throws. */
export const validateExactCiRunDetails = (
  value: unknown,
  expected: Pick<GitHubRun, "databaseId" | "headSha" | "event">,
): VerifiedGitHubRun => {
  const details = decodeRunDetails(value);
  if (Option.isNone(details)) throw new Error("Unexpected GitHub Actions run response.");
  const { run_number, status, conclusion, html_url, name } = details.value;
  return validateCiRunDetails(value, {
    databaseId: expected.databaseId,
    event: expected.event,
    headSha: expected.headSha,
    number: run_number,
    status,
    conclusion,
    url: html_url,
    workflowName: name,
  });
};

/** Accept a page or paginated response. Throw if any artifact lacks matching producer evidence. */
export const parseCiArtifacts = (
  value: unknown,
  run: VerifiedGitHubRun,
): ReadonlyArray<typeof Artifact.Type> => {
  const pages = Array.isArray(value) ? value : [value];
  return pages.flatMap((page: unknown) => {
    if (!isRecord(page) || !Array.isArray(page["artifacts"]))
      throw new Error("Unexpected GitHub Actions artifacts response.");
    return page["artifacts"].map((artifact: unknown) => {
      if (!isRecord(artifact)) throw new Error("Unexpected GitHub Actions artifact entry.");
      const decoded = decodeArtifact(artifact);
      if (
        Option.isNone(decoded) ||
        decoded.value.workflow_run.id !== run.databaseId ||
        decoded.value.workflow_run.head_sha !== run.headSha
      )
        throw new Error(`Artifact provenance is incomplete for CI run ${run.url}.`);
      const { id, name, digest } = decoded.value;
      return { id, name, digest };
    });
  });
};
