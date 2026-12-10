import { describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
vi.mock("node:crypto", { spy: true });

import {
  decodeExtensionNameSync,
  decodeHandleSync,
  formatFqn,
} from "@agentxm/extension-model/unstable/extensions";
import type { VisibilityEvaluation } from "../publish/index.js";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import {
  archiveSha256Hex,
  preparePublicationSet,
  publicationDescriptorDigest,
  publicationSetDigest,
  validatePublicationDescriptors,
  validatePublicationSetResponse,
  type PublicationDescriptor,
} from "./publication-set.js";

const skill: PublicationDescriptor = {
  target: {
    owner: decodeHandleSync("@acme"),
    type: "skill",
    name: decodeExtensionNameSync("review"),
    version: decodeVersionSync("1.2.0"),
  },
  participation: "publish",
  archiveSha256Hex: archiveSha256Hex(new TextEncoder().encode("skill")),
  visibility: { intent: null, request: "public" },
};

const pack: PublicationDescriptor = {
  target: {
    owner: decodeHandleSync("@acme"),
    type: "pack",
    name: decodeExtensionNameSync("team"),
    version: decodeVersionSync("2.0.0"),
  },
  participation: "publish",
  archiveSha256Hex: archiveSha256Hex(new TextEncoder().encode("pack")),
  visibility: { intent: null, request: null },
  pack: { dependencies: [] },
};

const evaluation = (
  descriptor: PublicationDescriptor,
  value: "public" | "private",
): VisibilityEvaluation => ({
  target: formatFqn(descriptor.target),
  intent: descriptor.visibility.intent,
  request: descriptor.visibility.request,
  resolved: { value, disposition: "establish", source: "explicit" },
  actual: null,
  comparison: "not-established",
  findings: [],
});

describe("publication set contract", () => {
  it("rejects duplicate targets and inconsistent descriptor shapes", () => {
    expect(() => validatePublicationDescriptors([skill, skill])).toThrow("Duplicate");
    expect(() =>
      validatePublicationDescriptors([
        {
          target: skill.target,
          participation: "publish",
          visibility: { intent: null, request: "public" },
        },
      ]),
    ).toThrow("archiveSha256Hex");
    expect(() =>
      validatePublicationDescriptors([{ ...skill, pack: { dependencies: [] } }]),
    ).toThrow("Pack declarations");
  });

  it("derives each local decision digest once and independently verifies a returned response", () => {
    const candidate = {
      kind: "resolved",
      target: skill.target,
      participation: skill.participation,
      visibility: evaluation(skill, "public"),
      condition: '"pv2-vector"',
    } as const;
    const input = {
      contract: "publication-set-v2",
      status: "admitted",
      candidates: [candidate],
      packs: [],
    } as const;
    const hashes = vi.mocked(createHash).mock.calls;
    const before = hashes.length;
    const prepared = preparePublicationSet([skill]);
    const outgoing = prepared.descriptors[0];
    if (outgoing === undefined) throw new Error("Expected the selected descriptor");
    Reflect.set(outgoing.target, "name", "changed-after-admission");
    const response = prepared.bind(input);
    expect(hashes.length - before).toBe(2);
    expect(validatePublicationSetResponse([skill], response)).toEqual(response);
    expect(hashes.length - before).toBe(4);
    expect(() =>
      validatePublicationSetResponse(
        [{ ...skill, visibility: { intent: null, request: "private" } }],
        response,
      ),
    ).toThrow("digest does not match");
    expect(hashes.length - before).toBe(5);
    expect(() =>
      preparePublicationSet([skill, pack]).bind({ ...input, candidates: [candidate, candidate] }),
    ).toThrow("incompatible candidate");
  });

  it("accepts only complete digest-bound admitted responses", () => {
    const descriptors = validatePublicationDescriptors([skill]);
    const response = {
      contract: "publication-set-v2",
      publicationSetDigest: publicationSetDigest(descriptors),
      status: "admitted",
      candidates: [
        {
          kind: "resolved",
          target: skill.target,
          participation: "publish",
          descriptorDigest: publicationDescriptorDigest(skill),
          visibility: evaluation(skill, "public"),
          condition: '"pv2-vector"',
        },
      ],
      packs: [],
    } as const;

    expect(validatePublicationSetResponse(descriptors, response)).toEqual(response);
    expect(() =>
      validatePublicationSetResponse(descriptors, {
        ...response,
        candidates: [
          {
            ...response.candidates[0],
            // A digest for a different descriptor cannot be rebound to this target.
            descriptorDigest: publicationDescriptorDigest(pack),
          },
        ],
      }),
    ).toThrow("incompatible candidate");
    expect(() =>
      validatePublicationSetResponse(descriptors, { ...response, candidates: [] }),
    ).toThrow("every candidate");
    expect(() =>
      validatePublicationSetResponse(descriptors, {
        ...response,
        status: "blocked",
      }),
    ).toThrow("conditions");
  });
});
