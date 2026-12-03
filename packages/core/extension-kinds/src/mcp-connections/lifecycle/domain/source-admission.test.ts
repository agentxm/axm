import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import { settleMcpSourceIdentity, type McpSourceAdmissionCodec } from "./source-admission.js";

const localName = decodeExtensionNameSync("context");

/** A source as admission sees it: where it is acquired from, and the package there. */
interface Source {
  readonly location: string;
  readonly fqn: string;
}

const codec: McpSourceAdmissionCodec<Source, string> = {
  encode: (source) => `key(${source.location}|${source.fqn})`,
  equals: (left, right) => left.location === right.location && left.fqn === right.fqn,
  display: (source) => `${source.fqn} from ${source.location}`,
};

const registry: Source = { location: "https://registry.example", fqn: "@acme/mcps/context" };

describe("MCP source identity admission", () => {
  it.effect("refuses a name already owned by an inline connection", () =>
    Effect.gen(function* () {
      const result = yield* Effect.result(
        settleMcpSourceIdentity({
          localName,
          requested: registry,
          requestedLocalPath: null,
          requestedLocator: "@acme/mcps/context",
          existing: { kind: "inline" },
          codec,
        }),
      );
      expect(result._tag).toBe("Failure");
      if (result._tag === "Failure") expect(result.failure.owningIdentity).toBe("inline");
    }),
  );
});
