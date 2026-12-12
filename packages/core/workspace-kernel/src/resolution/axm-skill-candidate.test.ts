import { SourceHashSchema } from "@agentxm/extension-model/unstable/sources/source-hash";
import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { exactVersion, extensionName, handle } from "../workspace-state/testing.js";
import { makeAxmSkillCompatibilityPolicyLayer } from "@agentxm/cli-maintenance/official-skill/composition";
import {
  validateAxmSkillCandidate,
  validateAxmSkillCandidateReadingSkillMd,
} from "./axm-skill-candidate.js";
import type { WorkspaceSkillRef } from "@agentxm/extension-model/unstable/extensions/refs/skill";

const VERSION = "1.2.3";

describe("validateAxmSkillCandidate", () => {
  let packageRoot: string;

  beforeEach(() => {
    packageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "axm-skill-candidate-"));
    fs.mkdirSync(path.join(packageRoot, "src"), { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(packageRoot, { recursive: true, force: true });
  });

  const ref = (): WorkspaceSkillRef => {
    const decodedName = extensionName("axm");
    const decodedOwner = handle("@agentxm");
    return {
      type: "skill",
      refType: "workspace",
      source: {
        type: "workspace",
        owner: decodedOwner,
        extensionType: "skill",
        name: decodedName,
      },
      owner: decodedOwner,
      name: decodedName,
      version: exactVersion(VERSION),
      scope: "project",
      location: packageRoot,
      sourceHash: SourceHashSchema.make(
        "dda18a0e21ae47c53b4309434cbc02ae8bf764fa83a6defbb719431242722aa7",
      ),
      skill: { name: decodedName, description: Option.none(), metadata: Option.none() },
    };
  };

  const writeCandidate = (range: string) => {
    fs.writeFileSync(
      path.join(packageRoot, "skill.json"),
      JSON.stringify({ owner: "@agentxm", type: "skill", name: "axm", version: VERSION }),
    );
    fs.writeFileSync(
      path.join(packageRoot, "src", "SKILL.md"),
      `---\nname: axm\ndescription: AXM guidance\nmetadata:\n  axm.sh/cli-version: ${VERSION}\n  axm.sh/cli-version-range: "${range}"\n---\n`,
    );
  };

  const run = (candidateRef: WorkspaceSkillRef) =>
    validateAxmSkillCandidate({
      ref: candidateRef,
      packageRoot,
      skillSourcePath: path.join(packageRoot, "src"),
    }).pipe(
      Effect.provide(
        Layer.mergeAll(NodeServices.layer, makeAxmSkillCompatibilityPolicyLayer(VERSION)),
      ),
    );

  it.effect("only official compatibility or an explicit body consumer opens SKILL.md", () =>
    Effect.gen(function* () {
      const real = yield* FileSystem.FileSystem;
      const body = path.join(packageRoot, "src", "SKILL.md");
      const manifest = path.join(packageRoot, "skill.json");
      const visited: string[] = [];
      const observed = FileSystem.make({
        ...real,
        readFile: (file) =>
          real.readFile(file).pipe(
            Effect.tap(() =>
              Effect.sync(() => {
                visited.push(file);
              }),
            ),
          ),
      });
      const official = ref();
      const owner = handle("@example");
      const args = {
        ref: { ...official, owner, source: { ...official.source, owner } },
        packageRoot,
        skillSourcePath: path.dirname(body),
      };
      writeCandidate(">=2.0.0 <3.0.0");
      yield* real.writeFileString(manifest, JSON.stringify({ owner, name: "axm", type: "skill" }));
      yield* Effect.gen(function* () {
        expect(yield* validateAxmSkillCandidate(args)).toBeNull();
        expect(visited.splice(0)).toEqual([manifest]);
        expect(
          (yield* validateAxmSkillCandidateReadingSkillMd(args)).skillMd.outcome,
        ).toMatchObject({ _tag: "Success" });
        expect(visited.splice(0)).toEqual([manifest, body]);
        writeCandidate(">=2.0.0 <3.0.0");
        expect(yield* validateAxmSkillCandidate(args).pipe(Effect.flip)).toMatchObject({
          _tag: "AxmSkillIncompatible",
        });
        expect(visited).toEqual([manifest, body]);
      }).pipe(Effect.provideService(FileSystem.FileSystem, observed));
    }).pipe(
      Effect.provide(
        Layer.mergeAll(NodeServices.layer, makeAxmSkillCompatibilityPolicyLayer(VERSION)),
      ),
    ),
  );

  it.effect("rejects incompatible official bytes before persistence", () => {
    writeCandidate(">=2.0.0 <3.0.0");
    return Effect.gen(function* () {
      const error = yield* Effect.flip(run(ref()));
      expect(error._tag).toBe("AxmSkillIncompatible");
    });
  });
});
