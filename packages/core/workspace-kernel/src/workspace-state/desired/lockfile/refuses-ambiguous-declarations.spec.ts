import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import * as Schema from "effect/Schema";
import { LockfileSchema } from "../../index.js";

export const specification = defineSpecification({
  requirement: "workspace/lockfile/refuses-ambiguous-declarations",
  title: "Accepted lockfile declarations cannot disappear through key collisions",
  statement:
    "AXM shall reject duplicate dependency names within a retained Pack and invalid local binding names before normalization. Every accepted binding and projection unit shall remain an own entry through decoding and encoding, including valid names that coincide with JavaScript prototype properties.",
  class: "functional",
  role: "supporting",
  goals: ["workspace-intent-fidelity", "trustworthy-distribution"],
  methods: ["example", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const decode = Schema.decodeUnknownSync(LockfileSchema);
const encode = Schema.encodeSync(LockfileSchema);
const archive = `sha512-${"A".repeat(86)}==`;
const tree = `sha256-tree-v2:${"0".repeat(64)}`;
const declaration = {
  "manifest-version": "1.0.0",
  "manifest-identity": "6cf3a7397ce5f1ffc9d3a34e710e5af91705184ae1e984e3dbdd7deb545a29fd",
  dependencies: [{ name: "@acme/skills/review", range: "^2.0.0" }],
};
const document = (kind: string, alias: string) => {
  const id = `registry.example.com/@acme/${kind}/review`;
  return {
    version: 1,
    package: [
      {
        id,
        source: { registry: "https://registry.example.com" },
        version: "1.0.0",
        archive,
        publisher: "hbnd_example",
        tree,
        ...(kind === "packs" ? declaration : {}),
      },
    ],
    [kind]: { [alias]: { package: id, name: `@acme/${kind}/review` } },
  };
};

describe("unambiguous lockfile declarations", () => {
  it("allows the same dependency name in separate retained Packs", () => {
    const first = document("packs", "first");
    const secondId = "other.example.com/@acme/packs/review";
    const original = {
      version: 1,
      package: [
        ...first.package,
        ...first.package.map((record) => ({
          ...record,
          id: secondId,
          source: { registry: "https://other.example.com" },
        })),
      ],
      packs: {
        first: { package: "registry.example.com/@acme/packs/review", name: "@acme/packs/review" },
        second: { package: secondId, name: "@acme/packs/review" },
      },
    };
    const encoded = encode(decode(original));
    expect(encoded.package).toHaveLength(2);
    for (const record of encoded.package ?? [])
      expect(record).toMatchObject({ dependencies: declaration.dependencies });
  });

  it.each(["^1.0.0", "^2.0.0"])("rejects a duplicate even when the first range is %s", (range) => {
    const original = document("packs", "review");
    expect(() =>
      decode({
        ...original,
        package: original.package.map((record) => ({
          ...record,
          dependencies: [{ name: "@acme/skills/review", range }, ...declaration.dependencies],
        })),
      }),
    ).toThrow(/Duplicate dependency.*first declared at dependencies\[0\]\.name/u);
  });

  // Every stored binding table shares one alias key schema, so one table carries the rows.
  it.each(["__proto__", "", "Bad", "-bad", "bad-", "bad\n", "a".repeat(65)])(
    "rejects invalid skills alias %j",
    (alias) => {
      expect(() => decode(document("skills", alias), { onExcessProperty: "error" })).toThrow();
    },
  );

  for (const kind of ["skills", "subagents", "rules", "hooks", "knowledge", "packs"]) {
    it(`retains a constructor alias in ${kind}`, () => {
      const original = document(kind, "constructor");
      expect(encode(decode(original))).toEqual(original);
    });
  }

  it("also refuses invalid aliases supplied through the joined view", () => {
    const view = decode(document("skills", "review"));
    expect(() =>
      Schema.encodeUnknownSync(LockfileSchema, { onExcessProperty: "error" })({
        ...view,
        skills: Object.fromEntries([["__proto__", view.skills["review"]]]),
      }),
    ).toThrow();
  });

  it("preserves prototype-named projection paths as own rows", () => {
    const row = { output: `sha256:${"a".repeat(64)}` };
    const original = {
      version: 1,
      projections: {
        rules: {
          contract: 1,
          units: Object.fromEntries([
            ["__proto__", row],
            ["constructor", row],
          ]),
        },
      },
    };
    const encoded = encode(decode(original));
    expect(encoded).toEqual(original);
    expect(Object.hasOwn(encoded.projections?.rules?.units ?? {}, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });
});
