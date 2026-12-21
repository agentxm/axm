import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";

import { decodeExtensionNameSync } from "@agentxm/extension-model/unstable/extensions";
import type { SkillExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";

import { MAX_QUEUED_ACQUISITIONS, observeAcquisitionQueue } from "./acquisition-queue.js";

const name = decodeExtensionNameSync("example");
const sourceRef: SkillExtensionRef = {
  type: "skill",
  refType: "local",
  name,
  skill: { name, description: Option.none(), metadata: Option.none() },
  source: { type: "local", path: "/source" },
  location: "file:///source/0",
};

describe("Bounded source acquisition queue", () => {
  it.effect("admits the scale fixture and refuses the next distinct source", () =>
    Effect.gen(function* () {
      const refs = Array.from({ length: MAX_QUEUED_ACQUISITIONS + 1 }, (_, index) => ({
        ...sourceRef,
        location: `file:///source/${index}`,
      }));
      const admitted = yield* observeAcquisitionQueue(refs.slice(0, MAX_QUEUED_ACQUISITIONS));
      expect(admitted.type).toBe("ready");
      if (admitted.type === "ready") expect(admitted.refs).toHaveLength(MAX_QUEUED_ACQUISITIONS);

      expect(yield* observeAcquisitionQueue(refs)).toEqual({
        type: "limit",
        limit: MAX_QUEUED_ACQUISITIONS,
      });
    }),
  );

  it.effect("deduplicates repeated refs before applying the limit", () =>
    Effect.gen(function* () {
      const refs = Array.from({ length: MAX_QUEUED_ACQUISITIONS + 1 }, () => sourceRef);
      const selected = yield* observeAcquisitionQueue(refs);
      expect(selected.type).toBe("ready");
      if (selected.type === "ready") expect(selected.refs).toEqual([sourceRef]);
    }),
  );
});
