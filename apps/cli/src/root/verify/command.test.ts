import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { afterEach } from "vitest";

import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { makeRecordedRegistryTransport } from "@agentxm/registry-client/testing";
import { ReleaseVerificationDocumentSchema } from "@agentxm/workspace-features/publishing";

import { ExecutionDirectory } from "../../execution-directory.js";
import { makeCliTestContext } from "../../test-support/test-helpers.js";
import { handleVerify, selectReleaseVerification } from "./command.js";

const isDocument = Schema.is(ReleaseVerificationDocumentSchema);

/** The emitted result, which the machine renderer records as the in-memory document. */
const decodeDocument = (data: unknown) => {
  if (!isDocument(data)) throw new Error("Expected one release verification document");
  return data;
};

/** The handler's input for exact references, through the same pre-runtime selector. */
const referencesOf = (...extension: ReadonlyArray<string>) =>
  selectReleaseVerification({
    extension,
    integrity: Option.none(),
    publishResult: Option.none(),
  });

/** A Registry that returns no metadata for any selected extension. */
const unavailableRegistry = () =>
  makeRecordedRegistryTransport(({ body }) => {
    const items = Schema.decodeUnknownSync(
      Schema.Struct({ items: Schema.Array(Schema.Struct({ key: Schema.String })) }),
    )(body).items;
    return {
      body: {
        schemaVersion: 2,
        purpose: "select",
        selectionPolicyVersion: "1",
        observedAt: "2026-11-14T10:00:00Z",
        results: items.map(({ key }) => ({ key, outcome: "unavailable" })),
      },
    };
  });

describe("axm verify handler", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect("completes a negative verification with exit 1", () => {
    const transport = unavailableRegistry();
    const context = makeCliTestContext({ machine: true, httpClient: transport.httpClient });
    return Effect.gen(function* () {
      const selection = yield* referencesOf("@acme/skills/private@1.0.0");
      const outcome = yield* handleVerify({ registry: Option.none(), selection });
      expect(outcome.exitCode).toBe(1);
      const document = decodeDocument(context.rendererState.results[0]?.result);
      expect(document.verdict.ok).toBe(false);
      expect(document.releases[0]?.presence.finding).toBe("extension-unavailable");
    }).pipe(Effect.provide(context.baseLayer));
  });

  it.effect(
    "reads a relative publish result from the execution directory, not the process's",
    () => {
      const directory = fs.realpathSync(
        fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-verify-execution-directory-")),
      );
      cleanups.push(() => fs.rmSync(directory, { recursive: true, force: true }));
      // Present only under the execution directory, and not a publish result.
      fs.writeFileSync(nodePath.join(directory, "publish.json"), "{");
      const context = makeCliTestContext({ machine: true });
      return Effect.gen(function* () {
        const failure = yield* Effect.flip(
          handleVerify({
            registry: Option.none(),
            selection: { mode: "publish-result", path: "publish.json" },
          }),
        );
        expect(failure).toMatchObject({
          code: "validation",
          detail: `The publish result at ${nodePath.join(directory, "publish.json")} is not valid JSON.`,
        });
      }).pipe(
        Effect.provideService(ExecutionDirectory, { path: decodeAbsolutePathSync(directory) }),
        Effect.provide(context.baseLayer),
      );
    },
  );
});
