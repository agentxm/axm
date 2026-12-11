import { nativeRetirements, quarantineReadStage } from "./workspace-observation-retirements.js";
/** Join the native read ledger to its exact operand, admitted authority, and intervening writes. */
import * as Schema from "effect/Schema";
import { temporaryLinkLifetimes } from "./workspace-observation-temporary-links.js";
import {
  confirmedDirectoryListings,
  type DirectoryWork,
} from "./workspace-observation-directory-publication.js";

const span = Schema.Struct({
  instructionSource: Schema.optional(Schema.String),
  instructionTarget: Schema.optional(Schema.String),
  name: Schema.String,
  spanId: Schema.String,
  boundary: Schema.optional(Schema.String),
  mode: Schema.optional(Schema.String),
  candidate: Schema.optional(Schema.String),
  attempt: Schema.optional(Schema.Int),
  directory: Schema.optional(Schema.String),
  claimHeld: Schema.optional(Schema.Boolean),
  copiedToScratch: Schema.optional(Schema.Boolean),
  workspaceEntry: Schema.optional(Schema.String),
});

export const nativeRead = Schema.Struct({
  extractedDirectory: Schema.optional(
    Schema.Struct({ root: Schema.String, state: Schema.Literals(["empty", "written"]) }),
  ),
  listedPublishedSkill: Schema.optional(Schema.String),
  treeOperand: Schema.optional(Schema.String),
  treeRoot: Schema.optional(Schema.Boolean),
  nativeOrigin: Schema.optional(Schema.String),
  target: Schema.String,
  outcome: Schema.optional(Schema.Literals(["present", "missing", "failure"])),
  operation: Schema.String,
  holder: Schema.Boolean,
  spans: Schema.Array(span),
  unit: Schema.optional(Schema.String),
  closure: Schema.optional(Schema.String),
  scope: Schema.optional(
    Schema.Struct({
      id: Schema.Int,
      observations: Schema.Boolean,
      active: Schema.Boolean,
    }),
  ),
  mutation: Schema.optional(Schema.Int),
  sequence: Schema.optional(Schema.Int),
  ordinal: Schema.optional(Schema.Int),
  answer: Schema.optional(Schema.String),
  listedSkillEntry: Schema.optional(Schema.String),
  spellingGrant: Schema.optional(
    Schema.Struct({
      entry: Schema.String,
      read: Schema.Int,
      published: Schema.Int,
      observed: Schema.Int,
    }),
  ),
  rollbackInode: Schema.optional(Schema.String),
  rollbackBackup: Schema.optional(
    Schema.Struct({
      snapshot: Schema.String,
      root: Schema.String,
      operand: Schema.String,
      inode: Schema.String,
      answer: Schema.String,
      donor: Schema.String,
    }),
  ),
  completedHookChildren: Schema.optional(Schema.Int),
  verifiedFileLock: Schema.optional(Schema.Boolean),
});

const writerPoint =
  /^(?:axm\.publish\.(?:snapshot|conflict-check|document|file|receipts|acquire-runtime-receipts|directory-readback|recheck-existing-claim|capture-rollback-preimage|batch-base|patch-base)|SettingsWriter\.|LockfileWriter\.|AcceptedResolutionWriter\.)/u;
const rawDocument = /^workspace\.read-model\.state\.(?:settings|lockfile)\.raw$/u;
const materializer =
  /(?:Manager\.materialize(?:Install|Removal|Uninstall)|Instructions\.(?:recordBeforeSourceWrite|reconcileAliasesAfterSourceWrite))$/u;
const liveAccess =
  /^(?:DesiredStateReader\.evaluate|SettingsReader\.(?:configuredAgents|entries|instructionsConfig|defaultRegistry|configuredSources)|LockfileReader\.state|Plan\.applyPlan)$/u;

type NativeRead = typeof nativeRead.Type;

// A retry reads the entire corpus if any prior selected source differed. Track answers across the
// capture and its confirming pass, while keeping distinct invocations and physical operands apart.
const knowledgePasses = () => {
  const captured = new Map<string, string>();
  const changed = new Set<string>();
  return (event: NativeRead) => {
    const pass = event.spans.find(
      (s) => s.name === "KnowledgeCorpus.capture" || s.name === "KnowledgeCorpus.confirm",
    );
    if (pass === undefined) return undefined;
    const result = { cause: undefined, identity: ["unverified Knowledge read"] };
    const { attempt } = pass;
    if (attempt === undefined || attempt < 1 || event.answer === undefined) return result;
    const enclosing = event.spans[event.spans.indexOf(pass) + 1]?.spanId;
    const invocation = JSON.stringify([enclosing, event.unit, event.closure, event.scope?.id]);
    const batch = JSON.stringify([invocation, attempt]);
    const operand = JSON.stringify([batch, event.target]);
    if (attempt > 1 && !changed.has(JSON.stringify([invocation, attempt - 1]))) return result;
    if (pass.name === "KnowledgeCorpus.capture") {
      if (captured.has(operand)) return result;
      captured.set(operand, event.answer);
    } else {
      const prior = captured.get(operand);
      if (prior === undefined) return result;
      if (prior !== event.answer) changed.add(batch);
    }
    return {
      cause: pass.name,
      identity: ["consistent Knowledge corpus", pass.name, attempt, event.mutation],
    };
  };
};

/** Each staging or verification read below checks a changed external authority in its own negative fixture. */
const kernel = "packages/core/workspace-kernel/src/";
const regionBaseTest = {
  source: kernel + "projection/native-managed-region.test.ts",
  name: "renders from the changed region base after a read-only preview and exclusive admission",
};
const beforeWrite = {
  "axm.projection.preview-region-base": regionBaseTest,
  "axm.projection.read-region-base": regionBaseTest,
  "axm.publish.confirm-insertion-base": {
    source: kernel + "projection/native-insertion-receipts.test.ts",
    name: "refuses a capture whose baseline disagrees with disk or whose leaf dangles",
  },
  "axm.publish.verify-before-quarantine": {
    source: kernel + "settlement/retirement.test.ts",
    name: "refuses a same-kind edit before the rename",
  },
  "axm.publish.read-locked-mcp-config": {
    source: kernel + "agent-adapters/mcps/sync-prepared-inputs.test.ts",
    name: "a foreign edit before the locked read is rendered again and preserved",
  },
};
const afterWrite = {
  "axm.publish.confirm-insertion-result": {
    source: kernel + "projection/native-insertion-receipts.test.ts",
    name: "refuses a record after a shared prior alias is retargeted after the write",
  },
  "axm.publish.record-native-postimage": {
    source: kernel + "projection/native-publication-interference.test.ts",
    name: "retains a foreign native entry changed after an in-place write and before recording",
  },
  "axm.publish.verify-complete-region": {
    source: kernel + "projection/native-managed-region.test.ts",
    name: "preserves a competing managed-region edit after the insertion receipt",
  },
  "axm.projection.read-mcp-consumer-config": {
    source: kernel + "agent-adapters/mcps/sync-prepared-inputs.test.ts",
    name: "consumer readback refuses a config changed after its native writer releases the lock",
  },
};
export const nativePublicationTests = new Map(Object.entries({ ...beforeWrite, ...afterWrite }));
const nativeAuthority = (
  event: NativeRead,
  knowledge: ReturnType<typeof knowledgePasses>,
  replaced: number,
) => {
  const pass = knowledge(event);
  if (pass) return pass;
  const projection = event.spans.find((s) => s.name === "axm.publish.skill-artifact");
  if (
    projection?.candidate &&
    event.holder &&
    event.target === projection.directory &&
    event.operation.toLowerCase().endsWith("readdir")
  ) {
    return {
      cause: "admit the selected native Skill entry before writing",
      identity: ["native Skill target admission", projection.candidate, event.mutation],
    };
  }
  const names = event.spans.map(({ name }) => name);
  const boundary = event.spans.find((item) => item.boundary !== undefined);
  const owner = event.closure ?? event.unit;
  const entered = event.spans.find((item) => item.name === "Plan.applyPlan");
  const claimPhase = event.spans.find(
    (s) => s.name === "axm.native.select-claim" || s.name === "axm.native.admit-claim",
  );
  const route = event.spans.find((s) => s.name === "axm.native.claim");
  if (event.holder && claimPhase && route?.workspaceEntry) {
    const after = claimPhase.name === "axm.native.admit-claim";
    if (route.claimHeld !== after)
      return {
        cause: undefined,
        identity: ["missing native shared claim", owner, route.workspaceEntry],
      };
    return {
      cause: claimPhase.name,
      identity: [
        "physical native claim",
        claimPhase.name,
        route.workspaceEntry,
        owner,
        event.mutation,
      ],
    };
  }
  if (
    event.verifiedFileLock === true &&
    owner &&
    event.holder &&
    names.includes("axm.native.file-lock") &&
    names.some(
      (name) => name === "axm.subagent.apply" || name === "McpServerManager.materializeRemoval",
    ) &&
    /readFile(?:Sync)?$/u.test(event.operation)
  ) {
    return {
      cause: "read the claimed native file under its exclusive lock",
      identity: ["exclusive native file", owner, event.target, event.mutation],
    };
  }
  const stable = event.scope?.active === true;
  const localCapture = event.spans.find(
    (span) => span.name === "SourceHostProviders.captureLocalPackage",
  );
  if (localCapture && !event.holder && !stable && names.includes("resolveExecutionCandidate")) {
    return {
      cause: localCapture.copiedToScratch
        ? "capture selected local input in acquired package"
        : undefined,
      identity: ["private local acquisition", owner, event.mutation],
    };
  }
  if (!event.holder && names.includes("axm.acquire.stage-package") && !stable) {
    const source = names.find(
      (n) => n === "ForkExtension.prepare" || n === "ImportNativeExtension.prepare",
    );
    if (source)
      return {
        cause: "acquire selected source into a private package",
        identity: ["stage selected package", source, event.mutation],
      };
  }
  const claim = names.find((name) => nativePublicationTests.has(name));
  if (
    claim &&
    event.holder &&
    (names.includes("Plan.applyPlan") ||
      names.includes("LintWorkspace.fix") ||
      (claim === "axm.publish.record-native-postimage" && names.includes("Setup.handle")))
  ) {
    const changed = (event.mutation ?? 0) > 0 || replaced > 0;
    if (Object.hasOwn(beforeWrite, claim) || changed)
      return {
        cause: claim,
        identity: ["native publication authority", claim, owner, event.mutation],
      };
    return { cause: undefined, identity: ["missing physical native publication", claim, owner] };
  }
  if (
    names.includes("Workspace.validateAuthoredRoot") &&
    !event.scope &&
    !event.holder &&
    event.operation.toLowerCase().endsWith("readdir")
  )
    return {
      cause: "validate selected authored roots",
      identity: ["workspace layout acquisition", event.mutation],
    };
  const publish = event.spans.find((span) => span.name === "axm.publish.validate-source");
  if (publish?.candidate && event.holder && names.includes("resolveExecutionCandidate"))
    return {
      cause: "revalidate selected publication before upload",
      identity: ["publish source validation", publish.candidate, owner, event.mutation],
    };
  if (names.includes("Hook.testFixtures")) {
    if (names.includes("Hook.selectFixtureInput") && (event.completedHookChildren ?? 0) > 0)
      return {
        cause: "select fixture input after completed child",
        identity: ["live Hook fixture input", event.completedHookChildren, event.mutation],
      };
    if (names.includes("Hook.readBeforeFixture"))
      return { cause: "Hook fixture input", identity: ["hook initial content", event.mutation] };
    const after = event.spans.find((s) => s.name === "Hook.verifyAfterFixture");
    if (after?.candidate && (event.completedHookChildren ?? 0) > 0)
      return {
        cause: "completed Hook child requires current package content",
        identity: [
          "after external hook",
          after.candidate,
          event.completedHookChildren,
          event.mutation,
        ],
      };
  }
  const exportStage = event.spans.find(
    (s) => s.name === "Hook.confirmExportSource" || s.name === "Hook.admitExportSource",
  );
  if (exportStage?.candidate) {
    const confirm =
      exportStage.name === "Hook.confirmExportSource" &&
      !event.holder &&
      names.includes("Hook.prepareExport");
    const admit =
      exportStage.name === "Hook.admitExportSource" &&
      event.holder &&
      names.includes("resolveExecutionCandidate");
    if (confirm || admit)
      return {
        cause: exportStage.name,
        identity: [
          "export selected content",
          exportStage.name,
          exportStage.candidate,
          event.mutation,
        ],
      };
  }
  const preflight = event.spans.find((item) => item.name === "SyncWorkspace.verifyPreflight");
  if (stable && preflight?.candidate)
    return {
      cause: preflight.name,
      identity: ["sync preflight guard", preflight.candidate, owner, event.mutation],
    };
  const seal = event.spans.find(
    (item) => item.name === "axm.candidate.seal" || item.name === "axm.candidate.review-preimage",
  );
  if (seal !== undefined)
    return {
      cause: seal.name,
      identity: ["candidate material", seal.name, seal.candidate, owner, event.mutation],
    };
  const admission = event.spans.find(
    (item) => item.name === "axm.candidate.pre-gate" || item.name === "axm.candidate.admission",
  );
  if (stable && boundary?.boundary === "verification" && admission !== undefined)
    return {
      cause: admission.name,
      identity: ["verified candidate", admission.name, admission.candidate, owner, event.mutation],
    };
  if (stable) {
    // This id identifies the retained Effect cell itself. The selected Registry's narrow
    // native settings reader enters a scope even outside a general workspace operation.
    const selected =
      names.some((name) => name === "workspace.read-model.state.settings.raw") &&
      (event.target === "<workspace>/axm.json" ||
        event.target === "<home>/.axm/workspace/axm.json");
    const purpose = boundary?.boundary ?? (selected ? "settings selection" : undefined);
    return {
      cause: purpose && purpose + " " + (boundary?.mode ?? "documents"),
      identity: ["read scope", event.scope?.id],
    };
  }
  const writer = event.spans.find((item) => writerPoint.test(item.name));
  if (writer !== undefined && event.holder) {
    // A closure's rollback snapshot and a conditional publication's preimage are separate
    // physical authorities. The trailing stage names distinguish them even on unchanged bytes.
    const hierarchy = names.filter((name) => writerPoint.test(name));
    const recheck = event.spans.find((item) => item.name === "axm.publish.recheck-existing-claim");
    if (recheck !== undefined)
      return {
        cause: "revalidation after re-acquiring the exact existing native claim",
        identity: ["admitted claim recheck", owner, event.mutation],
      };
    return {
      cause: "live publication " + hierarchy.join(" in "),
      identity: ["publication", owner, hierarchy, event.mutation],
    };
  }
  if (boundary?.boundary === "live-source" || boundary?.boundary === "verification") {
    return {
      cause: "independent " + boundary.boundary + " " + boundary.mode,
      identity: ["fresh boundary", boundary.boundary, owner, event.mutation],
    };
  }
  if (event.scope?.active === false)
    return { cause: undefined, identity: ["retired scope", event.scope.id] };
  if (
    !event.holder &&
    rawDocument.test(names[0] ?? "") &&
    (names.includes("Workspace.selectLocation") ||
      names.find((name) => !name.startsWith("workspace.read-model.")) === "axm.cli.command")
  ) {
    return { cause: "workspace document selection", identity: ["selection", event.mutation] };
  }
  if (event.holder && entered !== undefined) {
    const consumer = names.find((name) => liveAccess.test(name));
    if (consumer !== undefined) {
      const enclosing = names
        .slice(names.indexOf(consumer) + 1, names.indexOf(entered.name))
        .filter((name) => !name.startsWith("axm.resolve."));
      const stage = names.find((name) => materializer.test(name)) ?? enclosing[0] ?? consumer;
      return { cause: "admitted " + stage, identity: ["live unit", owner, stage, event.mutation] };
    }
  }
  return { cause: undefined, identity: ["unattributed native read", owner, event.mutation] };
};

export interface NativeMutation {
  readonly createdExclusiveFile?: true | undefined;
  readonly symlinkSource?: string | undefined;
  readonly directoryCreation?: string | undefined;
  readonly transaction?: number | undefined;
  readonly skillPlacement?: { readonly invocation: string; readonly source: string } | undefined;
  readonly unit?: string | undefined;
  readonly closure?: string | undefined;
  readonly aliasWriter?: string | undefined;
  readonly instructionStage?: string | undefined;
  readonly retirement?: string | undefined;
  readonly reconciliation?: string | undefined;
  readonly operation: string;
  readonly targets: ReadonlyArray<string>;
}

const eventVersions = (mutations: ReadonlyArray<NativeMutation>) => {
  const replaced = new Map<string, number[]>();
  for (const [index, mutation] of mutations.entries()) {
    if (!["rename", "rm", "rmdir"].includes(mutation.operation)) continue;
    for (const target of mutation.targets) {
      const list = replaced.get(target);
      if (list) list.push(index + 1);
      else replaced.set(target, [index + 1]);
    }
  }
  return (event: NativeRead) => {
    let last = 0;
    if (event.sequence !== undefined) {
      let target = event.target;
      for (;;) {
        const indexes = replaced.get(target);
        if (indexes) {
          let lower = 0,
            upper = indexes.length;
          while (lower < upper) {
            const mid = Math.floor((lower + upper) / 2);
            if ((indexes[mid] ?? Infinity) <= event.sequence) lower = mid + 1;
            else upper = mid;
          }
          last = Math.max(last, indexes[lower - 1] ?? 0);
        }
        const split = target.lastIndexOf("/");
        if (split < 0) break;
        target = target.slice(0, split);
      }
    }
    return last;
  };
};

/** A live execution review reselects potential readers of a Hook declaration.
 * Account for its namespace read only when the same physical declaration is read
 * in the review and independently fingerprinted on both sides of that review. */
const hookReviewAuthority = (event: NativeRead, index: number, events: readonly NativeRead[]) => {
  if (
    event.target !== "<workspace>/" ||
    !/readdir(?:Sync)?$/u.test(event.operation) ||
    event.holder ||
    !event.scope?.active ||
    !event.spans.some((s) => s.boundary === "live-source") ||
    !event.nativeOrigin?.includes("agent-adapters/hooks/native-config.ts")
  )
    return undefined;
  const review = event.spans.find((s) => s.name === "executionExposureRisks");
  const preparation = event.spans.find((s) => s.name === "Hook.prepareConfiguration");
  if (!review || !preparation) return undefined;
  const samePreparation = (other: NativeRead) =>
    !other.holder &&
    other.unit === event.unit &&
    other.spans.some((s) => s.spanId === preparation.spanId && s.name === preparation.name);
  const documents = events
    .slice(0, index)
    .filter(
      (other) =>
        samePreparation(other) &&
        other.outcome === "present" &&
        /readFile(?:Sync)?$/u.test(other.operation) &&
        other.scope?.id === event.scope?.id &&
        other.nativeOrigin?.includes("agent-adapters/hooks/native-config.ts") &&
        other.spans.some((s) => s.name === review.name && s.spanId === review.spanId),
    );
  for (const document of documents) {
    const nativeSeal = (other: NativeRead, stage: string) =>
      samePreparation(other) &&
      other.target === document.target &&
      other.outcome === "present" &&
      /readFile(?:Sync)?$/u.test(other.operation) &&
      other.spans.some((s) => s.name === stage && s.candidate);
    const before = events
      .slice(0, events.indexOf(document))
      .find((other) => nativeSeal(other, "axm.candidate.review-preimage"));
    if (
      !before ||
      !events.slice(index + 1).some((other) => nativeSeal(other, "axm.candidate.seal"))
    )
      continue;
    return {
      cause: "reselect native Hook readers during sealed execution review",
      identity: ["native Hook reader review", preparation.spanId, document.target, event.mutation],
    };
  }
  return undefined;
};

// A configured Hook may change after the candidate's outer admission while its
// unit is acquiring rollback custody. The locked comparison consumes those
// exact package files again. Repeating it inside the same unit is redundant.
const lockedHookConfigurationInput = (
  event: NativeRead,
  index: number,
  events: readonly NativeRead[],
) => {
  const root = event.spans.find((s) => s.name === "Hook.confirmConfigurationInput")?.directory;
  if (
    !root ||
    !event.target.startsWith(root + "/") ||
    !event.holder ||
    !event.unit ||
    !event.closure ||
    !event.scope?.active ||
    event.outcome !== "present" ||
    !/readFile(?:Sync)?$/u.test(event.operation)
  )
    return undefined;
  const resolver = event.spans.find((s) => s.name === "resolveExecutionCandidate");
  if (!resolver) return undefined;
  const admitted = events
    .slice(0, index)
    .find(
      (other) =>
        other.holder &&
        !other.closure &&
        !other.unit &&
        other.outcome === "present" &&
        other.target === event.target &&
        /readFile(?:Sync)?$/u.test(other.operation) &&
        other.spans.some((s) => s.name === resolver.name && s.spanId === resolver.spanId) &&
        other.spans.some((s) => s.name === "axm.candidate.admission" && s.candidate) &&
        other.spans.some((s) => s.boundary === "verification"),
    );
  return admitted
    ? {
        cause: "Hook.confirmConfigurationInput",
        identity: [
          "locked Hook configuration comparison",
          resolver.spanId,
          event.unit,
          event.closure,
          root,
        ],
      }
    : undefined;
};

// The resolver independently reads the native declaration and its current reader
// set after settling the candidate. Require both durable observations at admission
// and again during readback of the same candidate under the same physical holder.
const configuredReaderReadback = (
  event: NativeRead,
  index: number,
  events: readonly NativeRead[],
) => {
  const verify = "axm.verify.configured-agent-outcomes";
  const admitted = "axm.candidate.admission";
  const id = event.spans.find((s) => s.name === verify)?.candidate;
  const nativeCatalog = (r: NativeRead) =>
    r.target === "<workspace>/" &&
    /readdir(?:Sync)?$/u.test(r.operation) &&
    r.nativeOrigin?.includes("agent-adapters/hooks/native-config.ts");
  if (!id || !event.holder || !event.scope?.active || !nativeCatalog(event)) return undefined;
  const scope = event.scope.id;
  const selected = (r: NativeRead, stage: string) =>
    r.holder &&
    r.scope?.active &&
    r.unit === event.unit &&
    r.closure === event.closure &&
    r.spans.some((s) => s.name === stage && s.candidate === id) &&
    r.spans.some((s) => s.boundary === "verification");
  const bytes = (r: NativeRead) =>
    /readFile(?:Sync)?$/u.test(r.operation) && r.outcome === "present";
  const before = events.slice(0, index);
  const reverse = [...before].reverse();
  const admittedCatalog = reverse.find(
    (r) => nativeCatalog(r) && selected(r, admitted) && r.scope?.id !== scope,
  );
  if (!admittedCatalog) return undefined;
  const readback = reverse.find(
    (r) =>
      selected(r, verify) &&
      r.scope?.id === scope &&
      bytes(r) &&
      r.nativeOrigin?.includes("agent-adapters/hooks/native-config.ts"),
  );
  if (
    !readback ||
    !before
      .slice(0, before.indexOf(admittedCatalog) + 1)
      .some(
        (r) =>
          selected(r, admitted) &&
          r.scope?.id === admittedCatalog.scope?.id &&
          bytes(r) &&
          r.target === readback.target,
      )
  )
    return undefined;
  return { cause: verify, identity: [verify, id, readback.target, event.mutation] };
};

/** The shared claim table published this exact child after selection and before its parent was listed again. */
const postGrantSpelling = (event: NativeRead, index: number, events: readonly NativeRead[]) => {
  const { spellingGrant: grant, listedSkillEntry: leaf } = event;
  if (
    !grant ||
    !leaf ||
    !event.holder ||
    !event.unit ||
    !event.closure ||
    event.outcome !== "present" ||
    grant.entry !== leaf ||
    leaf.slice(0, leaf.lastIndexOf("/")) !== event.target ||
    !(grant.read < grant.published && grant.published < grant.observed) ||
    !event.operation.toLowerCase().endsWith("readdir") ||
    !event.spans.some((s) => s.name === "axm.native.admit-claim") ||
    !event.spans.some((s) => s.name === "axm.native.claim" && s.claimHeld)
  )
    return undefined;
  const writer = event.spans.find(
    (s) => s.name === "axm.publish.skill-artifact" && s.directory === event.target,
  );
  if (
    !writer?.candidate ||
    !events
      .slice(0, index)
      .some(
        (prior) =>
          prior.target === event.target &&
          prior.listedSkillEntry === leaf &&
          prior.holder &&
          prior.outcome === "present" &&
          prior.operation === event.operation &&
          prior.mutation === event.mutation &&
          prior.unit === event.unit &&
          prior.closure === event.closure &&
          !prior.spans.some((s) => s.name === "axm.native.claim") &&
          prior.spans.some(
            (s) =>
              s.name === writer.name &&
              s.spanId === writer.spanId &&
              s.candidate === writer.candidate,
          ),
      )
  )
    return undefined;
  return {
    cause: "confirmed the selected link spelling after its native claim was granted",
    identity: ["granted link spelling", grant.entry, grant.published],
  };
};

/** A rename returns a directory to its original inode. Its journal copy is a different tree.
 * Join a live identity check and a later equal read from the actual copied relative operand. */
const restoredBackupComparison = (
  event: NativeRead,
  index: number,
  events: readonly NativeRead[],
  writes: readonly NativeMutation[],
) => {
  const backup = event.rollbackBackup;
  if (
    !backup ||
    !backup.donor ||
    !event.rollbackInode ||
    !backup.inode ||
    event.rollbackInode === backup.inode ||
    !event.holder ||
    event.outcome !== "present" ||
    !event.answer ||
    event.answer !== backup.answer ||
    backup.operand !== event.target ||
    !(event.target === backup.root || event.target.startsWith(backup.root + "/")) ||
    !event.spans.some((s) => s.name === "axm.rollback.verify")
  )
    return undefined;
  const sameRead = (prior: NativeRead) =>
    prior.holder &&
    prior.outcome === "present" &&
    prior.target === event.target &&
    prior.operation === event.operation &&
    prior.rollbackInode === event.rollbackInode &&
    prior.answer === event.answer;
  const before = events.slice(0, index);
  const capture = before.find(
    (prior) =>
      sameRead(prior) &&
      prior.unit &&
      prior.closure &&
      prior.spans.some((s) => s.name === "axm.publish.snapshot" && s.spanId === backup.snapshot),
  );
  const restored = before
    .reverse()
    .find((prior) => sameRead(prior) && prior.spans.some((s) => s.name === "axm.rollback.restore"));
  if (
    !capture ||
    !restored ||
    capture.sequence === undefined ||
    restored.sequence === undefined ||
    event.sequence === undefined ||
    event.mutation === undefined ||
    restored.sequence > event.sequence ||
    restored.mutation !== event.mutation
  )
    return undefined;
  const renames = writes
    .slice(capture.sequence, restored.sequence)
    .filter((change) => change.operation === "rename" && change.targets.includes(backup.root));
  const [forward, reverse] = renames;
  if (
    renames.length !== 2 ||
    !forward ||
    !reverse ||
    forward.unit !== capture.unit ||
    forward.closure !== capture.closure ||
    forward.targets[0] !== backup.root ||
    !forward.targets[1] ||
    forward.targets[1] === backup.root ||
    reverse.targets[0] !== forward.targets[1] ||
    reverse.targets[1] !== backup.root
  )
    return undefined;
  return {
    cause: "compared restored entry with its independent journal copy",
    identity: ["restored journal copy", backup.snapshot, backup.donor],
  };
};

export const reconcileReads = (
  events: ReadonlyArray<NativeRead>,
  mutations: ReadonlyArray<NativeMutation> = [],
  work: ReadonlyArray<DirectoryWork> = [],
) => {
  const temporaryReads = new Map<NativeRead, { cause: string; identity: readonly string[] }>();
  for (const { throughLink, beforeRemoval } of temporaryLinkLifetimes(mutations, events)) {
    for (const [read, cause] of [
      [throughLink, "read through the created symlink to confirm support"],
      [
        beforeRemoval,
        "read the original file after removing its link to confirm cleanup ownership",
      ],
    ] as const)
      temporaryReads.set(read, { cause, identity: [cause] });
  }
  const confirmedListing = confirmedDirectoryListings(work, mutations);
  const replaced = eventVersions(mutations);
  const knowledge = knowledgePasses();
  const setupPlans = new Map<string, number>();
  const setupAuthority = (event: NativeRead) => {
    const stage = event.spans.find(
      (span) =>
        span.name === "Setup.planInstructionProjection" ||
        span.name === "Setup.admitInstructionProjection",
    );
    if (!stage) return undefined;
    const setup = event.spans.find((span) => span.name === "Setup.handle");
    if (!setup || event.sequence === undefined)
      return { cause: undefined, identity: ["missing setup source owner"] };
    if (stage.name === "Setup.planInstructionProjection")
      setupPlans.set(setup.spanId, event.sequence);
    else {
      const start = setupPlans.get(setup.spanId);
      if (
        !event.holder ||
        start === undefined ||
        !mutations
          .slice(start, event.sequence)
          .some(
            (mutation) =>
              mutation.operation === "rename" && mutation.targets.at(-1) === "<workspace>/axm.json",
          )
      )
        return {
          cause: undefined,
          identity: ["missing settings publication before bootstrap projection"],
        };
    }
    return { cause: stage.name, identity: [stage.name, event.mutation] };
  };
  // Executable Hook projection confirms the directories physically listed
  // while selecting this contributor, once each under independent authority.
  const capturedContributors = new Map<string, number>();
  const contributorAuthority = (event: NativeRead) => {
    if (!event.scope?.active || !event.operation.toLowerCase().endsWith("readdir"))
      return undefined;
    const settle = event.spans.find((s) => s.name === "SetActivation.settleLeaf");
    if (!settle) return undefined;
    const key = JSON.stringify([
      settle.spanId,
      event.unit,
      event.closure,
      event.holder,
      event.target,
      event.mutation,
    ]);
    if (event.spans.some((s) => s.name === "SetActivation.captureHookContributor")) {
      capturedContributors.set(key, event.scope.id);
      return undefined;
    }
    const confirm = event.spans.find((s) => s.name === "SetActivation.confirmHookContributors");
    if (!confirm) return undefined;
    const from = capturedContributors.get(key);
    if (
      from === undefined ||
      from === event.scope.id ||
      !confirm.directory ||
      !(event.target === confirm.directory || event.target.startsWith(confirm.directory + "/"))
    )
      return undefined;
    return { cause: confirm.name, identity: ["verify executable Hook membership", key] };
  };
  const instructionStages = new Map<string, { scope: number; sequence: number }>();
  const instructionAuthority = (event: NativeRead) => {
    const alias = event.spans.find(({ name }) => name === "Instructions.publishAlias");
    if (
      alias &&
      event.holder &&
      event.sequence !== undefined &&
      alias.instructionTarget &&
      (alias.instructionSource === event.target || alias.instructionTarget === event.target)
    ) {
      const write = mutations
        .slice(event.sequence)
        .find(
          (m) =>
            m.aliasWriter === alias.spanId &&
            m.targets.at(-1) === alias.instructionTarget &&
            ["writeFile", "symlink", "rename"].includes(m.operation),
        );
      if (write)
        return {
          cause: "admit source and target for the published instruction alias",
          identity: ["instruction alias", alias.instructionTarget, event.mutation],
        };
    }
    const stage = event.spans.find(({ name }) =>
      [
        "Instructions.preflight",
        "Instructions.afterTransition",
        "Instructions.verifyApplied",
      ].includes(name),
    );
    const invocation = event.spans.find(({ name }) => name === "Instructions.reconcile")?.spanId;
    if (
      !stage ||
      !invocation ||
      event.sequence === undefined ||
      !event.scope?.active ||
      !event.holder
    )
      return undefined;
    const key = (name: string) => JSON.stringify([invocation, event.closure, event.unit, name]);
    const first = instructionStages.get(key(stage.name));
    if (first && first.scope !== event.scope.id)
      return { cause: undefined, identity: ["repeated instruction verification"] };
    if (!first)
      instructionStages.set(key(stage.name), { scope: event.scope.id, sequence: event.sequence });
    if (stage.name === "Instructions.preflight") return undefined;
    const transition = stage.name === "Instructions.afterTransition";
    const previous =
      (!transition && instructionStages.get(key("Instructions.afterTransition"))) ||
      instructionStages.get(key("Instructions.preflight"));
    const protocol = transition ? "Instructions.transition" : "Instructions.publishOutputs";
    const receipt =
      previous &&
      mutations
        .slice(previous.sequence, event.sequence)
        .findIndex(
          (mutation) =>
            mutation.reconciliation === invocation &&
            mutation.instructionStage === protocol &&
            (transition
              ? mutation.operation === "rename" &&
                mutation.targets.at(-1) === "<workspace>/axm.json"
              : ["symlink", "rename", "writeFile", "copyFile", "rm", "unlink"].includes(
                  mutation.operation,
                )),
        );
    if (!previous || previous.scope === event.scope.id || receipt === undefined || receipt < 0)
      return { cause: undefined, identity: ["unwitnessed instruction transition", stage.name] };
    return {
      cause: stage.name,
      identity: [stage.name, event.closure, previous.sequence + receipt],
    };
  };
  const skillSources = new Map<string, number>();
  const placementAuthority = (event: NativeRead) => {
    const manager = event.spans.find((s) => s.name === "SkillManager.materializeInstall");
    if (!manager || !event.unit || !event.holder || event.sequence === undefined) return undefined;
    const fact = event.operation.toLowerCase().endsWith("readdir") ? "directory" : "bytes";
    const subject = JSON.stringify([manager.spanId, event.target, fact]);
    const prior = skillSources.get(subject);
    skillSources.set(subject, event.sequence);
    if (
      prior === undefined ||
      !event.spans.some((s) => s.name === "axm.projection.skill-inventory")
    )
      return undefined;
    if (event.spans.some((s) => s.name === "axm.projection.inspect-sibling-skill-packages")) {
      const member = event.listedPublishedSkill;
      const at =
        member &&
        event.outcome === "present" &&
        event.operation.endsWith("readdir") &&
        member.slice(0, member.lastIndexOf("/")) === event.target
          ? mutations
              .slice(prior, event.sequence)
              .findIndex(
                (m) =>
                  m.operation === "rename" &&
                  m.targets.length === 2 &&
                  m.targets[0] === member + ".axm-staging" &&
                  m.targets[1] === member &&
                  m.unit === event.unit &&
                  m.closure === event.closure,
              )
          : -1;
      return typeof at === "number" && at >= 0
        ? {
            cause: "select sibling Skill package entries after admitting a new canonical member",
            identity: ["published sibling in selected Skill store", manager.spanId, prior + at],
          }
        : {
            cause: undefined,
            identity: ["unconfirmed Skill store change", manager.spanId, member],
          };
    }
    const selects = (input: string) =>
      event.target === input ||
      event.target.startsWith(input + "/") ||
      (input.endsWith("/src") &&
        (event.target === input.slice(0, -4) ||
          event.target === input.slice(0, -4) + "/skill.json"));
    // Writer-owned destination directories already carry their own native mutation.
    // This witness applies only to the independently checked physical package source.
    if (
      !event.target.includes("/agent_extensions/") &&
      !mutations.some(
        (m) => m.skillPlacement?.invocation === manager.spanId && selects(m.skillPlacement.source),
      )
    )
      return undefined;
    const depth = mutations.slice(prior, event.sequence).findIndex((m) => {
      const placement = m.skillPlacement;
      return (
        m.operation === "symlink" &&
        placement?.invocation === manager.spanId &&
        m.unit === event.unit &&
        m.closure === event.closure &&
        selects(placement.source)
      );
    });
    return depth < 0
      ? {
          cause: undefined,
          identity: ["unwitnessed native Skill placement", manager.spanId, event.mutation],
        }
      : {
          cause: "inspect the canonical source after placing its native Skill link",
          identity: ["published native Skill", manager.spanId, prior + depth + 1, event.mutation],
        };
  };
  const emptyExtractions = new Set<string>();
  const measuredDirectories = new Set<string>();
  const preparedArchiveDirectory = (event: NativeRead) => {
    const receipt = event.extractedDirectory;
    if (
      !receipt ||
      event.outcome !== "present" ||
      !event.operation.toLowerCase().endsWith("readdir") ||
      !(event.target === receipt.root || event.target.startsWith(receipt.root + "/"))
    )
      return undefined;
    if (
      receipt.state === "empty" &&
      event.target === receipt.root &&
      event.spans.some((s) => s.name === "axm.archive.external-extract")
    ) {
      emptyExtractions.add(receipt.root);
      return {
        cause: "checked the newly allocated Registry extraction directory was empty",
        identity: ["Registry scratch empty"],
      };
    }
    if (receipt.state !== "written" || !emptyExtractions.has(receipt.root)) return undefined;
    if (event.spans.some((s) => s.name === "AcquiredPackage.measureRetainedScratch")) {
      measuredDirectories.add(event.target);
      return {
        cause: "measured the successfully extracted members for retained acquisition quota",
        identity: ["Registry retained scratch quota"],
      };
    }
    if (
      event.scope?.active &&
      !event.holder &&
      event.treeRoot &&
      event.target === receipt.root &&
      event.spans.some((s) => s.name === "InstallExtensions.plan") &&
      !event.spans.some((s) => s.name === "executionExposureRisks")
    )
      return {
        cause: "listed the first package tree after the archive populated its empty directory",
        identity: ["initial Registry package tree"],
      };
    if (
      event.holder &&
      event.unit &&
      event.unit === event.closure &&
      measuredDirectories.has(event.target) &&
      event.spans.some((s) => materializer.test(s.name))
    )
      return {
        cause: "copied the retained package members after workspace admission",
        identity: ["Registry package copy", event.unit],
      };
    return undefined;
  };
  const retirements = nativeRetirements(mutations);
  const selectedQuarantines = new Map<string, NativeRead>();
  const quarantineReads = new Map<NativeRead, { cause: string; identity: string[] }>();
  for (const event of events) {
    if (
      !event.holder ||
      event.outcome !== "present" ||
      !event.operation.toLowerCase().endsWith("readdir")
    )
      continue;
    const id = event.spans.find((s) => s.name === "axm.publish.retire-native")?.spanId;
    const receipt = id && retirements.get(id);
    if (
      !id ||
      !receipt ||
      event.unit !== receipt.unit ||
      event.closure !== receipt.closure ||
      event.target !== receipt.source.slice(0, receipt.source.lastIndexOf("/"))
    )
      continue;
    const stage = quarantineReadStage(receipt, event.sequence);
    if (!stage) continue;
    if (stage === "location") {
      // Earlier directory reads at this cursor may belong to preimage or claim selection.
      const earlier = selectedQuarantines.get(id);
      if (earlier) quarantineReads.delete(earlier);
      selectedQuarantines.set(id, event);
    }
    quarantineReads.set(event, {
      cause:
        stage === "location"
          ? "selected the native quarantine location"
          : "revalidated the native quarantine rename",
      identity: [id, stage],
    });
  }
  const seen = new Map<string, number>();
  const earlierStable = new Map<
    string,
    {
      index: number;
      scope: number;
      mutation: number | undefined;
      replacement: number;
      boundary: string;
      holder: boolean;
      closure: string | undefined;
    }
  >();
  return events.map((event, index) => {
    const boundary = event.spans.find((item) => item.boundary !== undefined);
    const replacement = replaced(event);
    const directory = event.spans.find((s) => s.name === "axm.publish.create-native-directory");
    const journalListing =
      directory &&
      event.holder &&
      event.sequence !== undefined &&
      event.operation.endsWith("readdir") &&
      event.outcome === "present" &&
      event.spans.some((s) => s.name === "axm.publish.record-created-directory") &&
      confirmedListing(
        directory.spanId,
        event.target,
        event.sequence,
        event.unit,
        event.closure,
        event.mutation,
      );
    const placement = placementAuthority(event);
    const { cause, identity } =
      (journalListing
        ? {
            cause: "confirmed the created directory is still empty before recording it",
            identity: ["created directory journal", directory.spanId],
          }
        : undefined) ??
      postGrantSpelling(event, index, events) ??
      restoredBackupComparison(event, index, events, mutations) ??
      temporaryReads.get(event) ??
      preparedArchiveDirectory(event) ??
      placement ??
      configuredReaderReadback(event, index, events) ??
      hookReviewAuthority(event, index, events) ??
      lockedHookConfigurationInput(event, index, events) ??
      contributorAuthority(event) ??
      quarantineReads.get(event) ??
      instructionAuthority(event) ??
      setupAuthority(event) ??
      nativeAuthority(event, knowledge, replacement);
    const primitive = event.operation.replace(/^promises\./u, "").replace(/Sync$/u, "");
    const fact = primitive === "readdir" ? "directory membership" : "document content";
    // Synchronous, promise, callback, and fd-open spellings observe the same physical fact.
    const key = JSON.stringify([event.target, fact, ...identity, replacement]);
    let prior = seen.get(key);
    const operand = JSON.stringify([event.target, fact]);
    const previous = earlierStable.get(operand);
    if (
      event.scope?.active &&
      cause !== "axm.verify.configured-agent-outcomes" &&
      cause !== "reselect native Hook readers during sealed execution review" &&
      cause !== "SetActivation.confirmHookContributors" &&
      cause !== "SyncWorkspace.verifyPreflight" &&
      cause !== "Setup.admitInstructionProjection" &&
      cause !== "Instructions.afterTransition" &&
      cause !== "Instructions.verifyApplied" &&
      !cause?.startsWith("KnowledgeCorpus.") &&
      (boundary?.boundary === "stable" ||
        boundary?.boundary === "live-source" ||
        (boundary?.boundary === "verification" && !cause?.startsWith("axm.candidate.")))
    ) {
      if (
        previous !== undefined &&
        previous.scope !== event.scope.id &&
        previous.mutation === event.mutation &&
        previous.replacement === replacement &&
        previous.boundary === boundary.boundary &&
        previous.holder === event.holder &&
        previous.closure === event.closure
      )
        prior ??= previous.index;
      earlierStable.set(operand, {
        index,
        scope: event.scope.id,
        mutation: event.mutation,
        replacement,
        boundary: boundary.boundary,
        holder: event.holder,
        closure: event.closure,
      });
    } else if (
      event.holder !== previous?.holder ||
      event.mutation !== previous?.mutation ||
      replacement !== previous?.replacement ||
      boundary?.boundary === "verification" ||
      boundary?.boundary === "live-source" ||
      cause?.startsWith("axm.candidate.") ||
      cause === "SyncWorkspace.verifyPreflight"
    ) {
      // A different operand's write or a sibling wrapper's new span cannot reset this comparison.
      earlierStable.delete(operand);
    }
    seen.set(key, index);
    const reviewIndex = event.spans.findIndex(
      ({ name }) =>
        name === "axm.candidate.review-preimage" ||
        name === "executionExposureRisks" ||
        name === "axm.candidate.seal",
    );
    const review =
      reviewIndex < 0 || event.holder || event.outcome !== "present"
        ? undefined
        : event.spans.slice(reviewIndex + 1).find(({ name }) => name === "axm.observation.phase")
            ?.spanId;
    const gate = event.holder
      ? event.spans.find(
          (span) =>
            span.candidate &&
            (span.name === "axm.candidate.admission" ||
              span.name === "axm.verify.configured-agent-outcomes" ||
              span.name === "axm.verify.transaction"),
        )
      : undefined;
    const insertion =
      event.verifiedFileLock && event.holder && event.outcome === "present"
        ? event.spans.find(
            (span) =>
              span.name === "axm.publish.confirm-insertion-base" ||
              span.name === "axm.publish.confirm-insertion-result",
          )
        : undefined;
    const writer =
      insertion && event.spans.find((span) => span.name === "axm.native.file-lock")?.spanId;
    return {
      ...(gate?.candidate
        ? { materialGate: { id: gate.spanId, candidate: gate.candidate, name: gate.name } }
        : {}),
      ...(review
        ? { materialReview: { owner: review, stage: event.spans[reviewIndex]?.name } }
        : {}),
      index,
      ordinal: event.ordinal,
      retirement: event.spans.find((s) => s.name === "axm.publish.retire-native")?.spanId,
      admission: event.spans.find(
        (item) => item.name === "axm.candidate.admission" && item.candidate,
      )?.spanId,
      fileLock: event.verifiedFileLock
        ? event.spans.find((s) => s.name === "axm.native.file-lock")?.spanId
        : undefined,
      insertionRead:
        writer && insertion
          ? {
              lock: writer,
              gate:
                insertion.name === "axm.publish.confirm-insertion-base"
                  ? ("before" as const)
                  : ("after" as const),
            }
          : undefined,
      treeOperand: event.treeOperand,
      treeRoot: event.treeRoot,
      extractedDirectory: event.extractedDirectory,
      outcome: event.outcome,
      target: event.target,
      operation: event.operation,
      holder: event.holder,
      unit: event.unit,
      closure: event.closure,
      scope: event.scope,
      boundary: boundary?.boundary,
      mode: boundary?.mode,
      mutation: event.mutation,
      sequence: event.sequence,
      owner: event.spans.find((item) => !item.name.startsWith("workspace.read-model."))?.name,
      cause,
      prior,
      unexplained: prior !== undefined || cause === undefined,
    };
  });
};
