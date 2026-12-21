import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

import { LocalInspection, LocalInspectionDocumentSchema } from "./index.js";
import { ShowAgentOutputStatusSchema } from "./show/agent-output-status.js";
import { AUTHORING_TYPES, makeAuthoredExtensionFixture } from "./testing.js";

describe("Shared outcomes in typed inspection", () => {
  for (const type of AUTHORING_TYPES) {
    it.effect(type, () => {
      const fixture = makeAuthoredExtensionFixture(type);
      const read = LocalInspection.query({
        selection: { kind: "identities", identities: ["example"] },
        types: [type],
        agents: ["claude-code", "codex"],
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            const document = yield* read;
            expect(
              Schema.decodeUnknownSync(LocalInspectionDocumentSchema)(document, {
                onExcessProperty: "error",
              }),
            ).toEqual(document);
            const result = document.items[0];
            if (result === undefined)
              return yield* Effect.die(new Error("Expected inspected subject"));
            expect(result.agentOutputStatuses.length).toBeGreaterThan(0);
            expect(result.identity).toMatchObject({ type, name: "example" });
            for (const row of result.agentOutputStatuses) {
              const contextual = {
                ...row,
                extensionType: result.identity.type,
                name: result.identity.name,
              };
              expect(
                Schema.decodeUnknownSync(ShowAgentOutputStatusSchema)(contextual, {
                  onExcessProperty: "error",
                }),
              ).toEqual(contextual);
              expect(row).not.toHaveProperty("extensionType");
              expect(row).not.toHaveProperty("name");
              expect(row).not.toHaveProperty("agent");
              expect(row).not.toHaveProperty("status");
            }
            expect(result.agentOutputStatuses).toContainEqual(
              expect.objectContaining({
                agentId: "codex",
                outcome: "not-applicable",
                reasonCode: "agent-not-configured",
              }),
            );
            for (const reference of result.nativeLocationRefs) {
              expect(
                document.nativeLocations.filter((entry) => entry.id === reference),
              ).toHaveLength(1);
            }
            for (const location of document.nativeLocations) {
              expect(
                document.nativeReaderDeclarations.filter(
                  (entry) => entry.id === location.readerDeclarationRef,
                ),
              ).toHaveLength(1);
            }
            expect(fixture.requests).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    });
  }
});
