import { describe, expect, it } from "vitest";
import * as Data from "effect/Data";
import { serializeErrorCauseChain } from "../app-error/cause-chain.js";

import { makeAppError } from "../app-error/index.js";
import { makeJsonErrorEnvelopeFromAppError } from "./json-envelope.js";

describe("JSON error envelope cause chain", () => {
  it("omits causes by default and includes them only at the requested detail", () => {
    const cause = new Error("cause message");
    const error = makeAppError({ code: "internal", detail: "failed", cause });
    expect(makeJsonErrorEnvelopeFromAppError(error)).not.toHaveProperty("cause");
    expect(makeJsonErrorEnvelopeFromAppError(error, { verbose: true })).toMatchObject({
      cause: [{ _tag: "Error", message: "cause message" }],
    });
    expect(
      JSON.stringify(makeJsonErrorEnvelopeFromAppError(error, { verbose: true })),
    ).not.toContain('"stack"');
    expect(makeJsonErrorEnvelopeFromAppError(error, { debug: true })).toMatchObject({
      cause: [{ stack: expect.any(String) }],
    });
  });

  it("uses the tag rather than serializing unclassified cause fields into a message", () => {
    class UntoldFailure extends Data.TaggedError("UntoldFailure")<{ readonly raw: unknown }> {}
    const privateValue = "PRIVATE_UNCLASSIFIED_FIELD_42";
    const causes = serializeErrorCauseChain(new UntoldFailure({ raw: { privateValue } }));
    expect(causes).toEqual([{ _tag: "UntoldFailure", message: "UntoldFailure" }]);
    expect(JSON.stringify(causes)).not.toContain(privateValue);
    expect(serializeErrorCauseChain({ _tag: "Unclassified", raw: privateValue })).toEqual([
      { _tag: "Unclassified", message: "Unclassified" },
    ]);
  });
});
