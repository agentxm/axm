import * as Schema from "effect/Schema";
import { afterAll, beforeAll, describe, expect, it } from "@effect/vitest";
import { ErrorEnvelope, HelpTopicDocument } from "./test-support/machine-documents.js";

import { makeOutputControlsFixture } from "./test-support/output-controls-harness.js";

const environments = [
  { label: "ASCII request", env: { AXM_ASCII: "1" } },
  { label: "dumb terminal", env: { TERM: "dumb" } },
  { label: "non-UTF-8 LC_ALL", env: { LC_ALL: "C" } },
  { label: "non-UTF-8 LC_CTYPE", env: { LC_CTYPE: "POSIX" } },
  { label: "non-UTF-8 LANG", env: { LANG: "C" } },
] satisfies ReadonlyArray<{ readonly label: string; readonly env: NodeJS.ProcessEnv }>;

const failureDocument = (stdout: string) => {
  const document: unknown = JSON.parse(stdout);
  if (
    typeof document !== "object" ||
    document === null ||
    Array.isArray(document) ||
    !("diagnosticId" in document)
  )
    throw new Error("Expected a failure document with an invocation diagnostic ID");
  const { diagnosticId, ...content } = document;
  expect(diagnosticId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u);
  return { diagnosticId, content };
};

describe("Machine output ignores human symbol selection", () => {
  const successArgs = ["help", "environment", "--json"];
  const failureArgs = ["help", "部署-café-unknown", "--json"];
  type Run = Awaited<ReturnType<ReturnType<typeof makeOutputControlsFixture>["run"]>>;
  // Every row compares against the same ordinary documents from one disposable home.
  let fixture: ReturnType<typeof makeOutputControlsFixture>;
  let ordinarySuccess: Run;
  let ordinaryFailure: Run;
  beforeAll(async () => {
    fixture = makeOutputControlsFixture();
    ordinarySuccess = await fixture.run(successArgs);
    ordinaryFailure = await fixture.run(failureArgs);
  });
  afterAll(() => fixture?.cleanup());

  it.each(environments)("$label preserves successful and failed documents", async ({ env }) => {
    const success = await fixture.run(successArgs, env);
    const failure = await fixture.run(failureArgs, env);

    expect(ordinarySuccess.exitCode, ordinarySuccess.stdout + ordinarySuccess.stderr).toBe(0);
    const result = Schema.decodeUnknownSync(HelpTopicDocument)(JSON.parse(ordinarySuccess.stdout));
    expect(result.result.topic).toBe("environment");
    expect(result.result.content).toContain("AXM_ASCII");
    expect(ordinaryFailure.exitCode).not.toBe(0);
    const refusal = Schema.decodeUnknownSync(ErrorEnvelope)(JSON.parse(ordinaryFailure.stdout));
    expect(refusal.detail).toContain("部署-café-unknown");
    expect(ordinaryFailure.stderr.length).toBeGreaterThan(0);
    expect(success).toEqual(ordinarySuccess);
    const ordinaryDocument = failureDocument(ordinaryFailure.stdout);
    const requestedDocument = failureDocument(failure.stdout);
    expect(requestedDocument.content).toEqual(ordinaryDocument.content);
    expect(requestedDocument.diagnosticId).not.toBe(ordinaryDocument.diagnosticId);
    expect(failure.exitCode).toBe(ordinaryFailure.exitCode);
    expect(failure.stderr).toBe(ordinaryFailure.stderr);
  });
});
