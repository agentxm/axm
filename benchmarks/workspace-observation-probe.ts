import { observeLockDirectoryGrants } from "./workspace-observation-lock-directories.js";
import { observeDirectoryPublications } from "./workspace-observation-directory-publication.js";
import { observeNativeClaimGrants } from "./workspace-observation-claim-grants.js";
import type { FirstWorkContext } from "./workspace-observation-first-receipt.js";
// Bun preloads this independent recorder only for measured source CLI invocations.
import fs from "node:fs";
import {
  observeRegistryArchiveReads,
  registryExtractions,
  observeRegistryPublicationLocks,
} from "./workspace-observation-registry-reads.js";
import { hash } from "node:crypto";
import {
  makeFirstWorkRecorder,
  nativeCallSites,
  selectedCallSites,
  metadataAnswer,
  metadataOperations,
} from "./workspace-observation-first-work.js";
import { mock } from "bun:test";
import {
  demandComparisons,
  installDemandProbe,
  installNativeWorkProbe,
  isReplay,
  secondConsumerWork,
  selectedNativeOrigin,
} from "./workspace-observation-demand-probe.js";
import childProcess from "node:child_process";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import type { AnySpan } from "effect/Tracer";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const output = process.env["AXM_WORKSPACE_PROBE_OUTPUT"];
if (output === undefined) throw new Error("A workspace observation recorder needs an output file.");
const workspace = process.env["AXM_WORKSPACE_PROBE_ROOT"] ?? process.cwd();
const home = process.env["AXM_USER_HOME"];
const sentinel = path.join(workspace, "workspace-observation-fixture", "ordinary");
const holder = path.join(workspace, ".axm", "tmp", "workspace-transition.lock", "holder.json");
const lockDirectories = observeLockDirectoryGrants(workspace);
const extractedPackages = registryExtractions();
const nativeExists = fs.existsSync;
const nativeStat = fs.statSync;
const readWitness = fs.readFileSync;
const nativeLstat = fs.lstatSync;
const nativeRealPath = fs.realpathSync;
const instructionFixture = process.env["AXM_WORKSPACE_PROBE_INSTRUCTION_TRANSITION"] === "1";
const settingsIdentity = () => {
  const info = nativeStat(path.join(workspace, "axm.json"), {
    bigint: true,
    throwIfNoEntry: false,
  });
  return info && [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join("/");
};
const initialSettings = instructionFixture ? settingsIdentity() : undefined;
const instructionFixtureState = () => ({
  settingsReplaced: settingsIdentity() !== initialSettings,
  aliasPresent: nativeExists(path.join(workspace, "CLAUDE.md")),
  ignorePresent: nativeExists(path.join(workspace, ".gitignore")),
});
const visits: Array<"locked" | "unlocked"> = [];
const operands = new Map<string, Record<string, number>>();
// The historical reference lacks the newer service. Match Effect's public context identity and
// read only its bounded lifetime metadata, without constructing or altering the production service.
const observationScope = Context.Reference<object | undefined>(
  "@agentxm/workspace-kernel/operations/observation-cell/CurrentObservationScope",
  { defaultValue: () => undefined },
);
// Keep the identity of an independently admitted unit, never its user-supplied name.
const unit = Context.Service<{ readonly unitId: string }>(
  "@agentxm/workspace-kernel/operations/operation-events/CurrentOperationUnit",
);
const closure = Context.Reference<string | undefined>(
  "@agentxm/workspace-kernel/settlement/CurrentWorkspaceClosure",
  { defaultValue: () => undefined },
);
const transaction = Context.Reference<Option.Option<object>>(
  "@agentxm/workspace-kernel/settlement/CurrentWorkspaceTransaction",
  { defaultValue: () => Option.none() },
);
const sourceVersions = Context.Reference<{ readonly fileSystem: object } | undefined>(
  "@agentxm/workspace-kernel/locations/ReadableFileVersions",
  { defaultValue: () => undefined },
);
const transactionIds = new WeakMap<object, number>();
let nextTransaction = 0;
const currentTransactionId = (fiber: ReturnType<typeof Fiber.getCurrent>) => {
  const owner = fiber && Option.getOrUndefined(Context.get(fiber.context, transaction));
  if (owner === undefined) return undefined;
  let id = transactionIds.get(owner);
  if (id === undefined) {
    id = ++nextTransaction;
    transactionIds.set(owner, id);
  }
  return id;
};
const privateId = (value: string | undefined) =>
  value === undefined ? undefined : hash("sha256", value, "hex").slice(0, 24);
const portIds = new WeakMap<object, number>();
let nextPort = 0;
const identityOfPort = (port: object) => {
  const existing = portIds.get(port);
  if (existing !== undefined) return existing;
  const id = ++nextPort;
  portIds.set(port, id);
  return id;
};
const scopeIds = new WeakMap<object, number>();
let nextScope = 0;
const currentScope = (fiber: ReturnType<typeof Fiber.getCurrent>) => {
  if (!fiber) return undefined;
  const scope = Context.get(fiber.context, observationScope);
  if (
    !scope ||
    !("isActive" in scope) ||
    typeof scope.isActive !== "function" ||
    !("observations" in scope) ||
    typeof scope.observations !== "boolean"
  )
    return undefined;
  let id = scopeIds.get(scope);
  if (id === undefined) {
    id = ++nextScope;
    scopeIds.set(scope, id);
  }
  return { id, active: scope.isActive() === true, observations: scope.observations };
};
let nativeClaims = 0;
const heldClaims = new Set<string>();
const admittedClaims = new Set<string>();
const publishedSkillReads = new Map<string, string>();
// A material capture identifies itself with its actual digest at completion. The
// recorder joins the earlier native calls to that result when it emits the trace.
const materialCaptures = new Map<string, Extract<AnySpan, { _tag: "Span" }>>();
const materialOf = (span: Extract<AnySpan, { _tag: "Span" }>) => {
  const selected = span.attributes.get("axm.candidate.material-inputs");
  if (
    selected !== undefined ||
    (span.name !== "axm.candidate.seal" && span.name !== "axm.candidate.review-preimage")
  )
    return selected;
  const pending = "capture/" + span.spanId;
  materialCaptures.set(pending, span);
  return pending;
};
const comparedRows = new Map<string, Extract<AnySpan, { _tag: "Span" }>>();
const ownerKey = (unit: string | undefined, closure: string | undefined) =>
  JSON.stringify([unit, closure]);
const lockedEntries = new Map<string, Set<string>>();
const claimOperands = new Map<string, string>();
type EntryKind = "file" | "directory" | "link" | "missing";
const preimageMaterials = new Map<string, EntryKind>();
const observedAncestors = new Set<string>();
const rollbackDirectories = new Set<string>();
const rollbackDonors = new Map<string, { readonly entry: string; readonly version: string }>();
const savedSnapshots = new Map<
  string,
  { readonly entry: string; readonly kind: "file" | "directory"; readonly completed: number }
>();
const acquiredTargets = new Map<string, string>();
const directoryPublications = observeDirectoryPublications(() => firstWork.markBoundary());
const relationToClaim = (absolute: string, claim: string | undefined) => {
  if (!claim) return undefined;
  const entry = claimOperands.get(claim);
  if (!entry) return undefined;
  if (entry === absolute) return "entry" as const;
  if (entry.startsWith(absolute + path.sep)) return "ancestor" as const;
  if (
    ["axm.json", ".axm"].includes(path.basename(absolute)) &&
    entry.startsWith(path.dirname(absolute) + path.sep)
  )
    return "marker" as const;
  return undefined;
};
// Source providers may have read the directory before the integrity view asks for
// its digest. The benchmark binds the exact root argument of the strict walker,
// including external scratch, and independently checks its native identity at entry.
const contentHashCaller = Context.Reference<string | undefined>(
  "axm/benchmark/explicit-content-hash",
  {
    defaultValue: () => undefined,
  },
);
const selectedProjectionText = Context.Reference<string | undefined>(
  "axm/benchmark/selected-projection-text",
  { defaultValue: () => undefined },
);
const selectedTree = Context.Reference<
  { readonly directory: string; readonly id: string } | undefined
>("axm/benchmark/materialized-tree-root", {
  defaultValue: () => undefined,
});
const treeRole = (name: string) =>
  name === "Handoff.readUpstreamTree" || name === "Handoff.readInstalledTree";
let publicationClaim: (directory: string) => number | undefined = () => undefined;
// The OS must have returned this exact name as a symlink in this census.
const typedLinkNames = new Map<string, { id: string; links: Set<string> }>();
const firstContext = (): FirstWorkContext | undefined => {
  if (isReplay()) return undefined;
  const fiber = Fiber.getCurrent();
  const scope = currentScope(fiber);
  const walked = fiber && Context.get(fiber.context, selectedTree);
  const fs =
    fiber && Option.getOrUndefined(Context.getOption(fiber.context, FileSystem.FileSystem));
  const phase = fiber && Context.get(fiber.context, observationScope);
  const boundPort = fs && phase && "fileSystem" in phase ? phase.fileSystem === fs : undefined;
  const port = fs && identityOfPort(fs);
  const selected = phase && "physicalSource" in phase && phase.physicalSource;
  const sourcePort =
    typeof selected === "object" &&
    selected !== null &&
    "fileSystem" in selected &&
    typeof selected.fileSystem === "object" &&
    selected.fileSystem !== null
      ? identityOfPort(selected.fileSystem)
      : undefined;
  const current = fiber?.cache.span;
  let span = current;
  let boundary: string | undefined;
  let contentGuard: string | undefined;
  let layoutNamespace: FirstWorkContext["layoutNamespace"];
  let markerCapture: string | undefined;
  let retirement: string | undefined;
  let namespaceProbe: string | undefined;
  let initializedDocument: "before" | "after" | "confirm" | undefined;
  const lineage: string[] | undefined =
    process.env["AXM_WORKSPACE_WORK_DETAIL"] === "1" ? [] : undefined;
  if (lineage) {
    for (let frame = fiber?.cache.stackFrame; frame !== undefined; frame = frame.parent) {
      const sites = selectedCallSites(frame.stack() ?? "");
      if (sites.length > 0) lineage.push(frame.name + " at " + sites.slice(0, 2).join(" "));
    }
  }
  let candidate: string | undefined;
  let freshBoundary: string | undefined;
  let candidateStage: string | undefined;
  let registryStage: string | undefined;
  let publicationCondition: FirstWorkContext["publicationCondition"];
  let archiveCallback: string | undefined;
  let archiveDecision: "admit" | "consume" | undefined;
  let candidateProof: string | undefined;
  let readExecution: string | undefined;
  let commandOperation: string | undefined;
  let syncPreparation: string | undefined;
  let syncConfirmation: string | undefined;
  let claimStage: "select" | "admit" | "acquire" | undefined;
  let claimOperation: string | undefined;
  let fileLock: string | undefined, selectedFile: string | undefined;
  let insertionIdentity: string | undefined;
  let settingsMutation: string | undefined;
  let settingsRaw = false,
    patchingSettings = false;
  let versionProbe: string | undefined, skillReader: string | undefined;
  let acceptedBatchBase: string | undefined;
  let acceptedWriter: Extract<AnySpan, { _tag: "Span" }> | undefined;
  let configuredMembership = false,
    validation = false,
    rollback = false;
  let snapshot: string | undefined, snapshotEntry: string | undefined;
  let restoration: string | undefined;
  let snapshotStage: FirstWorkContext["snapshotStage"];
  let journalEntry: string | undefined;
  let skillDestination: string | undefined;
  let nativeVerification: string | undefined;
  let linkCensus: FirstWorkContext["linkCensus"];
  let selectingSkillEntries: string | undefined;
  let inspectedCompetingSkill: string | undefined;
  let skillSourceStage: "inspect" | "publish" | undefined;
  let skillSourceCheck: FirstWorkContext["skillSourceCheck"];
  let directoryEntry: string | undefined;
  let directoryVerification: FirstWorkContext["directoryVerification"];
  let directoryCreation: string | undefined;
  let lockTransition: string | undefined;
  let directoryStage: FirstWorkContext["directoryStage"];
  let treeAuthority: string | undefined;
  let gitSubcommand: "remote" | "ls-remote" | undefined;
  while (span?._tag === "Span") {
    if (span.name === "LocalRegistry.publishCondition") {
      const directory = span.attributes.get("axm.registry.entry"),
        gate = span.attributes.get("axm.registry.gate");
      if (typeof directory === "string" && (gate === "upload" || gate === "preview"))
        publicationCondition = {
          entry: firstWork.identity(directory),
          gate,
          claim: publicationClaim(directory),
        };
    }
    if (span.name === "Registry.acquirePlanningPackage") registryStage ??= "planning-acquisition";
    if (span.name === "Registry.confirmPlanningPackage") registryStage ??= "planning-review";
    if (span.name === "LocalRegistry.withAccessibleContent") archiveCallback ??= span.spanId;
    if (span.name === "LocalRegistry.admitArchive") archiveDecision ??= "admit";
    if (span.name === "LocalRegistry.readAdmittedArchive") archiveDecision ??= "consume";
    if (span.name === "axm.registry.eligibility") {
      const stage = span.attributes.get("axm.eligibility.phase");
      if (typeof stage === "string") registryStage ??= stage;
    }
    if (span.name === "workspace.read-model.state.settings.raw") settingsRaw = true;
    if (
      span.name === "axm.publish.document" &&
      span.attributes.get("axm.document.kind") === "settings"
    )
      patchingSettings = true;
    if (span.name.startsWith("SettingsWriter.")) settingsMutation ??= span.spanId;
    if (span.name === "axm.publish.retire-native") retirement ??= span.spanId;
    if (span.name === "axm.content.version-before-read") versionProbe = span.spanId;
    if (span.name === "SkillManager.materializeInstall") skillReader = span.spanId;
    if (span.name === "SettingsReader.configuredAgents") configuredMembership = true;
    if (span.name === "axm.verify.transaction") validation = true;
    if (span.name === "axm.publish.capture-rollback-preimage") {
      rollback = true;
      snapshotStage ??= "capture";
    }
    if (span.name === "axm.rollback.restore" || span.name === "axm.rollback.verify")
      restoration ??= span.spanId;
    if (span.name === "axm.publish.confirm-rollback-copy") snapshotStage ??= "copied";
    if (span.name === "axm.publish.recheck-existing-claim") snapshotStage ??= "recheck";
    if (span.name === "axm.publish.capture-ancestor-route") snapshotStage ??= "ancestors";
    if (span.name === "axm.publish.verify-preimage-entry") snapshotStage ??= "verify";
    if (span.name === "axm.publish.snapshot" && !snapshot && workspace) {
      snapshot = span.spanId;
      const entry = span.attributes.get("axm.native.workspace-entry");
      if (typeof entry === "string") snapshotEntry = materialName(path.resolve(workspace, entry));
    }
    if (span.name === "axm.publish.batch-base") acceptedBatchBase = span.spanId;
    if (span.name === "AcceptedResolutionWriter.setAccepted") acceptedWriter = span;
    if (span.name === "Git.getRemoteUrl") gitSubcommand = "remote";
    if (span.name === "Git.listRemoteRefs") gitSubcommand = "ls-remote";
    if (!treeAuthority && fiber && treeRole(span.name))
      treeAuthority = Context.get(fiber.context, selectedTree)?.id;
    if (span.name === "axm.skill.inspect-proposed-source") skillSourceStage = "inspect";
    if (span.name === "axm.skill.publish-selected-link") skillSourceStage = "publish";
    if (
      span.name === "axm.directory.first-link-census" ||
      span.name === "axm.directory.capture-link-census"
    )
      linkCensus = {
        id: span.spanId,
        stage: span.name === "axm.directory.first-link-census" ? "first" : "capture",
      };
    if (span.name === "axm.projection.select-skill-entries") selectingSkillEntries = span.spanId;
    if (span.name === "axm.projection.inspect-competing-skill-source")
      inspectedCompetingSkill = span.spanId;
    if (span.name === "axm.verify.required-native-outputs") nativeVerification = span.spanId;
    if (span.name === "axm.publish.skill-artifact" && workspace) {
      const directory = span.attributes.get("axm.projection.directory");
      const name = span.attributes.get("axm.projection.name");
      if (typeof directory === "string" && typeof name === "string")
        skillDestination = materialName(path.resolve(workspace, directory, name));
    }
    if (skillSourceStage && skillDestination && span.name === "SkillManager.materializeInstall")
      skillSourceCheck = {
        stage: skillSourceStage,
        destination: skillDestination,
        invocation: span.spanId,
      };
    if (span.name === "axm.publish.verify-directory-tree") {
      const relative = span.attributes.get("axm.native.workspace-entry");
      const entry =
        typeof relative === "string" && directoryName(path.resolve(workspace, relative));
      if (entry) directoryVerification = { entry, id: span.spanId };
    }
    if (span.name === "axm.lock.acquire-transition") lockTransition = span.spanId;
    if (span.name === "axm.publish.record-created-directory") directoryStage = "recorded";
    if (span.name === "axm.publish.create-native-directory") {
      directoryCreation = span.spanId;
      const subject = span.attributes.get("axm.native.workspace-entry");
      if (typeof subject === "string" && workspace && !directoryEntry)
        directoryEntry = directoryName(path.resolve(workspace, subject));
    }
    if (
      !directoryStage &&
      workspace &&
      (span.name === "axm.publish.admit-native-directory" ||
        span.name === "axm.publish.identify-created-directory")
    ) {
      const entry = span.attributes.get("axm.native.workspace-entry");
      if (typeof entry === "string") {
        directoryEntry = directoryName(path.resolve(workspace, entry));
        directoryStage = span.name === "axm.publish.admit-native-directory" ? "admit" : "created";
      }
    }
    if (span.name === "axm.publish.capture-ancestor-route" && workspace) {
      const entry = span.attributes.get("axm.native.workspace-entry");
      if (typeof entry === "string") journalEntry = materialName(path.resolve(workspace, entry));
    }
    if (span.name === "axm.publish.confirm-insertion-identity" && workspace) {
      const relative = span.attributes.get("axm.native.workspace-entry");
      if (typeof relative === "string")
        insertionIdentity = materialName(path.resolve(workspace, relative));
    }
    if (span.name === "axm.native.file-lock") fileLock ??= span.spanId;
    if (span.name === "axm.native.select-file-lock" && workspace) {
      const subject = span.attributes.get("axm.native.workspace-entry");
      if (typeof subject === "string")
        selectedFile ??= materialName(path.resolve(workspace, subject));
    }
    if (span.name === "axm.native.claim") {
      claimOperation = span.spanId;
      const entry = span.attributes.get("axm.native.workspace-entry");
      if (typeof entry === "string" && workspace)
        claimOperands.set(span.spanId, path.resolve(workspace, entry));
    }
    if (!claimStage) {
      if (span.name === "axm.native.select-claim") claimStage = "select";
      if (span.name === "axm.native.acquire-claim") claimStage = "acquire";
      if (span.name === "axm.native.admit-claim") claimStage = "admit";
    }
    lineage?.push(span.name);
    if (
      span.name === "axm.layout.select-root-namespace" ||
      span.name === "axm.layout.confirm-root-namespace"
    ) {
      layoutNamespace = span.name === "axm.layout.select-root-namespace" ? "selected" : "confirmed";
      namespaceProbe = span.spanId;
    }
    if (span.name === "axm.content.initial-version-before-read") {
      initializedDocument = "before";
      contentGuard = "before";
    }
    if (span.name === "axm.content.initial-version-after-read") {
      initializedDocument = "after";
      contentGuard = "after";
    }
    if (span.name === "axm.content.confirm-initial-version") initializedDocument = "confirm";
    if (span.name === "axm.native.observe-workspace-markers") markerCapture = span.spanId;
    if (span.name === "axm.content.version-before-read") contentGuard = "before";
    if (span.name === "axm.content.version-after-read") contentGuard = "after";
    if (span.name === "axm.directory.version-before-list") contentGuard = "before-list";
    if (span.name === "axm.directory.version-after-list") contentGuard = "after-list";
    const declared = span.attributes.get("axm.observation.boundary");
    if (span.name === "axm.cli.operation") commandOperation = span.spanId;
    if (span.name === "axm.observation.phase" && declared === "stable") readExecution = span.spanId;
    const material = materialOf(span);
    if ((declared === "verification" || declared === "live-source") && !freshBoundary)
      freshBoundary = declared;
    if (
      !candidateStage &&
      [
        "axm.candidate.admission",
        "axm.candidate.pre-gate",
        "axm.candidate.seal",
        "axm.candidate.review-preimage",
      ].includes(span.name)
    ) {
      candidateStage = span.name;
      if (typeof material === "string") candidateProof = privateId(material);
    }
    if (span.name === "SyncWorkspace.prepare") syncPreparation ??= privateId(span.spanId);
    if (span.name === "SyncWorkspace.verifyPreflight" && typeof material === "string")
      syncConfirmation ??= privateId(material);
    if (!boundary && typeof declared === "string") boundary = declared;
    if (!candidate && typeof material === "string") candidate = privateId(material);
    span = Option.getOrUndefined(span.parent);
  }
  const unitId =
    fiber && privateId(Option.getOrUndefined(Context.getOption(fiber.context, unit))?.unitId);
  const closureId = fiber && privateId(Context.get(fiber.context, closure));
  const selectedOwner = ownerKey(unitId, closureId);
  if (unitId && acceptedWriter && versionProbe) comparedRows.set(selectedOwner, acceptedWriter);
  const preceding = unitId && comparedRows.get(selectedOwner);
  const completed =
    preceding &&
    preceding.status._tag === "Ended" &&
    preceding.status.exit._tag === "Success" &&
    preceding.attributes.get("axm.accepted-row.comparison");
  const versionHost =
    fiber &&
    (versionProbe || contentGuard === "after" || markerCapture || snapshotStage === "copied")
      ? Context.get(fiber.context, sourceVersions)?.fileSystem
      : undefined;
  const versionPort = versionHost && identityOfPort(versionHost);
  const versionSourcePort =
    versionHost && (versionHost === fs || (boundPort && versionPort === sourcePort))
      ? versionPort
      : undefined;
  const documentUse = !versionProbe
    ? undefined
    : rollback
      ? ("rollback" as const)
      : acceptedWriter
        ? ("compare" as const)
        : validation
          ? ("verify" as const)
          : skillReader
            ? configuredMembership
              ? ("membership" as const)
              : ("prepare" as const)
            : undefined;
  const journalKey = (entry: string) => JSON.stringify([unitId, closureId, entry]);
  if (claimOperation && claimStage === "admit" && heldClaims.has(claimOperation)) {
    admittedClaims.add(claimOperation);
    const target = claimOperands.get(claimOperation);
    const subject = target !== undefined && materialName(target);
    if (subject && (unitId || closureId)) acquiredTargets.set(journalKey(subject), claimOperation);
    if (target !== undefined && fileLock !== undefined) {
      const entries = lockedEntries.get(fileLock) ?? new Set();
      entries.add(target);
      lockedEntries.set(fileLock, entries);
    }
  }
  return {
    boundary,
    freshBoundary,
    registryStage,
    publicationCondition,
    archiveCallback,
    archiveDecision,
    gitSubcommand,
    treeAuthority,
    treeOperand: walked?.id,
    workspaceTree: walked ? materialName(walked.directory) : undefined,
    contentHashCaller: fiber ? Context.get(fiber.context, contentHashCaller) : undefined,
    candidate,
    candidateStage,
    candidateProof,
    readExecution: commandOperation ?? readExecution,
    syncPreparation,
    syncConfirmation,
    contentGuard,
    layoutNamespace,
    markerCapture,
    retirement,
    namespaceProbe,
    ...(namespaceProbe && sourcePort !== undefined ? { namespaceSourcePort: sourcePort } : {}),
    initializedDocument,
    directoryEntry,
    directoryVerification,
    skillSourceCheck,
    nativeVerification,
    linkCensus,
    selectingSkillEntries,
    inspectedCompetingSkill,
    skillPlacementTarget: skillDestination,
    directoryStage,
    directoryCreation,
    lockTransition,
    directoryClaimTarget:
      directoryCreation && claimOperation && claimOperands.has(claimOperation)
        ? materialName(claimOperands.get(claimOperation) ?? "")
        : undefined,
    versionProbe,
    settingsMutation:
      versionProbe && settingsMutation && (patchingSettings || settingsRaw)
        ? { owner: settingsMutation, stage: patchingSettings ? "patch" : "selected" }
        : undefined,
    versionSourcePort,
    documentUse,
    skillReader: documentUse && skillReader,
    publishedSkill: documentUse && publishedSkillReads.get(selectedOwner),
    acceptedComparison:
      (versionProbe || nativeVerification) &&
      (completed === "changed" || completed === "unchanged") &&
      preceding
        ? preceding.spanId
        : undefined,
    acceptedBatchBase: versionProbe && acceptedBatchBase,
    acceptedWriter: documentUse && acceptedWriter?.spanId,
    snapshot,
    snapshotEntry,
    restoration,
    snapshotStage,
    copiedEntry:
      snapshotStage === "copied" && snapshot ? savedSnapshots.get(snapshot)?.entry : undefined,
    snapshotClaim: snapshotEntry && acquiredTargets.get(journalKey(snapshotEntry)),
    journalEntry,
    journalClaim:
      journalEntry === undefined ? undefined : acquiredTargets.get(journalKey(journalEntry)),
    port,
    boundPort,
    nativeClaims,
    fileLock,
    insertionIdentity,
    selectedFile,
    fileClaimTarget:
      fileLock && claimOperation && claimOperands.has(claimOperation)
        ? materialName(claimOperands.get(claimOperation) ?? "")
        : undefined,
    claimStage,
    claimHold:
      claimStage === "admit" && claimOperation ? claimGrants.hold(claimOperation) : undefined,
    claimGrant:
      claimStage === "admit" && claimOperation ? claimGrants.grant(claimOperation) : undefined,
    claimOperation,
    nativeOrigin: selectedNativeOrigin(fiber),
    mutationIndex: mutations.length,
    completedHookChildren,
    lineage: lineage?.join(" > "),
    scope: scope?.id,
    active: scope?.active,
    observations: scope?.observations,
    holder: nativeExists(holder),
    owner: current?._tag === "Span" ? current.name : undefined,
    unit: unitId,
    closure: closureId,
    transaction:
      directoryCreation || directoryVerification || claimOperation || settingsMutation
        ? currentTransactionId(fiber)
        : undefined,
  };
};
const firstWork = makeFirstWorkRecorder(
  firstContext,
  () => readOrdinal,
  () => {
    const fiber = Fiber.getCurrent();
    return fiber && Context.get(fiber.context, selectedProjectionText);
  },
);
const claimGrants = observeNativeClaimGrants(firstWork.markBoundary);
type RecordedSpan = {
  readonly instructionSource?: string | undefined;
  readonly instructionTarget?: string | undefined;
  readonly name: string;
  readonly spanId: string;
  readonly boundary?: string;
  readonly mode?: string;
  readonly candidate?: string | undefined;
  readonly attempt?: number;
  readonly directory?: string | undefined;
  copiedToScratch?: boolean;
  readonly claimHeld?: boolean;
  readonly workspaceEntry?: string | undefined;
};
type NativeRead = {
  listedSkillEntry?: string;
  spellingGrant?: { entry: string; read: number; published: number; observed: number };
  rollbackInode?: string;
  rollbackBackup?: {
    snapshot: string;
    root: string;
    operand: string;
    inode: string;
    answer: string;
    donor: string;
  };
  extractedDirectory?: { readonly root: string; readonly state: "empty" | "written" };
  listedPublishedSkill?: string;
  readonly treeOperand?: string;
  readonly treeRoot?: boolean;
  answer?: string;
  outcome?: "present" | "missing" | "failure";
  readonly nativeOrigin?: string | undefined;
  readonly ordinal: number;
  readonly sequence: number;
  readonly completedHookChildren: number;
  readonly verifiedFileLock?: boolean;
  readonly target: string;
  readonly mutation: number;
  readonly operation: string;
  readonly holder: boolean;
  readonly unit?: string | undefined;
  readonly closure?: string | undefined;
  readonly spans: ReadonlyArray<RecordedSpan>;
  readonly scope: ReturnType<typeof currentScope>;
  readonly stack: ReadonlyArray<string>;
};
// A completed journal copy binds its private backup to its admitted workspace root.
const copiedTrees = new Map<string, { snapshot: string; root: string }>();
const rollbackStatuses = new Map<string, string>();
const comparedReads = new Map<string, NativeRead>();
const rollbackKey = (span: string, operand: string) => JSON.stringify([span, operand]);
const copyMember = (absolute: string) => {
  if (!absolute.includes(".snap") || !copiedTrees.size) return undefined;
  let root = absolute;
  while (root !== path.dirname(root)) {
    const copy = copiedTrees.get(root);
    if (copy) return { ...copy, operand: path.join(copy.root, path.relative(root, absolute)) };
    root = path.dirname(root);
  }
  return undefined;
};
const rollbackAnswer = (operation: string, value: unknown) => {
  if (operation === "readFile" && (typeof value === "string" || value instanceof Uint8Array))
    return firstWork.identity(value);
  if (
    operation === "readdir" &&
    Array.isArray(value) &&
    value.every((name) => typeof name === "string")
  )
    return firstWork.identity(JSON.stringify([...value].sort()));
  return undefined;
};
const documentReads: NativeRead[] = [];
const workspaceReads: NativeRead[] = [];
let readOrdinal = 0;
let completedHookChildren = 0;
// Link each selected source operand to a completed file or directory at the same
// relative position inside this acquisition's private native destination.
const localCaptures = new Map<
  string,
  { root: string; inputs: Array<{ relative: string; span: RecordedSpan }>; copied: Set<string> }
>();
const observedDirectories = new Set<string>();
const instructionVisits: (NativeRead & {
  readonly fixtureState?: ReturnType<typeof instructionFixtureState>;
})[] = [];
const mutationVersions = new Map<string, number>();
const mutations: {
  createdExclusiveFile?: true;
  symlinkSource?: string;
  changedDirectories?: string[];
  directoryCreation?: string;
  releasedLockDirectory?: string;
  transaction?: number | undefined;
  skillPlacement?: { readonly invocation: string; readonly source: string };
  fileWriteLock?: string;
  aliasWriter?: string;
  instructionStage?: string;
  retirement?: string;
  reconciliation?: string;
  operation: string;
  targets: string[];
  unit: string | undefined;
  closure: string | undefined;
}[] = [];
const coordinationNamespace = /(?:^|[\\/])\.axm-runtime[\\/]physical-boundaries(?:[\\/]|$)/u;
const materialName = (absolute: string) => {
  if (coordinationNamespace.test(absolute)) return undefined;
  const prefix =
    absolute === workspace || absolute.startsWith(workspace + path.sep) ? workspace : home;
  if (prefix === undefined || !(absolute === prefix || absolute.startsWith(prefix + path.sep)))
    return undefined;
  const relative = path.relative(prefix, absolute);
  if (/(?:^|\/)(?:\.git|\.axm\/(?:tmp|cache|diagnostics))(?:\/|$)/u.test(relative))
    return undefined;
  if (prefix === home && !relative.startsWith(".axm/workspace/")) return undefined;
  return (prefix === workspace ? "<workspace>/" : "<home>/") + relative;
};
const directoryName = (absolute: string) =>
  absolute === lockDirectories.scratchDir ? "<workspace>/.axm/tmp" : materialName(absolute);
// Public material names omit inputs outside the selected workspace and home. The
// source benchmark also follows trees explicitly selected by a production package
// reader. Neither their absolute location nor their relative entry names leave
// the child process. A physical alias still has its separately recorded inode.
const externalTrees = new Set<string>();
const selectedTreeEntry = (absolute: string) => {
  if (
    !externalTrees.size ||
    absolute === workspace ||
    absolute.startsWith(workspace + path.sep) ||
    (home && (absolute === home || absolute.startsWith(home + path.sep)))
  )
    return undefined;
  let ancestor = absolute;
  while (ancestor !== path.dirname(ancestor)) {
    if (externalTrees.has(ancestor)) {
      const parts = path.relative(ancestor, absolute).split(path.sep).filter(Boolean);
      if (parts.includes(".git")) return undefined;
      return (
        "<selected-tree>/" + [privateId(ancestor), ...parts.map((p) => privateId(p))].join("/")
      );
    }
    ancestor = path.dirname(ancestor);
  }
  return undefined;
};
let directories = 0;
let workspaceListings = 0;

// O_PATH carries identity but cannot read bytes. Observe the adapter's own fstat, without
// issuing another one, and use it once against the same fiber's next named stat.
const isPathOnly = (flags: unknown) =>
  process.platform === "linux" && typeof flags === "number" && (flags & 0o10000000) !== 0;
const openedIdentity = new WeakMap<object, { readonly path: string; readonly answer: string }>();
const observePathHandles =
  (open: typeof fs.promises.open): typeof fs.promises.open =>
  async (target, flags, mode) => {
    const fiber = Fiber.getCurrent();
    const handle = await open(target, flags, mode);
    if (!fiber || !isPathOnly(flags) || typeof target !== "string") return handle;
    let observation: { readonly path: string; readonly answer: string } | undefined;
    const stat = handle.stat.bind(handle);
    Object.defineProperty(handle, "stat", {
      value: async (...args: Parameters<typeof stat>) => {
        const owner = Fiber.getCurrent();
        const info = await stat(...args);
        if (owner === fiber) {
          observation = { path: path.resolve(target), answer: metadataAnswer(info, undefined) };
          openedIdentity.set(fiber, observation);
        }
        return info;
      },
    });
    const close = handle.close.bind(handle);
    Object.defineProperty(handle, "close", {
      value: () => {
        if (observation && openedIdentity.get(fiber) === observation) openedIdentity.delete(fiber);
        return close();
      },
    });
    return handle;
  };

const record = (operation: string, target: unknown, flags: unknown) => {
  const absolute =
    target instanceof URL && target.protocol === "file:"
      ? fileURLToPath(target)
      : typeof target === "string"
        ? path.resolve(target)
        : undefined;
  if (absolute === undefined || coordinationNamespace.test(absolute)) return;
  const project = absolute === workspace || absolute.startsWith(workspace + path.sep);
  const user = home !== undefined && (absolute === home || absolute.startsWith(home + path.sep));
  const external = !project && !user ? selectedTreeEntry(absolute) : undefined;
  const name = project
    ? "<workspace>/" + path.relative(workspace, absolute)
    : user
      ? "<home>/" + path.relative(home, absolute)
      : (external ?? "<external>");
  const primitive = operation.replace(/^promises\./u, "").replace(/Sync$/u, "");
  const pathOnly = primitive === "open" && isPathOnly(flags);
  const readableOpen =
    primitive === "open" &&
    !pathOnly &&
    (flags === undefined ||
      typeof flags === "function" ||
      (typeof flags === "string"
        ? flags.startsWith("r") || flags.includes("+")
        : typeof flags === "number" && (flags & 3) !== fs.constants.O_WRONLY));
  const isDocument =
    [
      "<workspace>/axm.json",
      "<workspace>/axm.lock",
      "<home>/.axm/workspace/axm.json",
      "<home>/.axm/workspace/axm.lock",
    ].includes(name) &&
    (primitive === "readFile" || readableOpen);
  const isSentinel =
    absolute === sentinel && ["readdir", "readdirSync", "promises.readdir"].includes(operation);
  if (primitive !== "open" || readableOpen || pathOnly) secondConsumerWork(primitive);
  const selectedInput =
    (project || external !== undefined || name.startsWith("<home>/.axm/workspace/")) &&
    !/(?:^|\/)(?:\.git|\.axm\/(?:tmp|cache|diagnostics))(?:\/|$)/u.test(name);
  const payload =
    selectedInput && (primitive === "readFile" || primitive === "readdir" || readableOpen);
  let onRead: ((value: unknown, error?: unknown) => number) | undefined;
  if (isDocument || isSentinel || payload) {
    if (primitive === "readdir") observedDirectories.add(absolute);
    if (!mutationVersions.has(absolute)) mutationVersions.set(absolute, 0);
    const spans: RecordedSpan[] = [];
    const fiber = Fiber.getCurrent();
    let span: AnySpan | undefined = fiber?.cache.span;
    while (span?._tag === "Span") {
      const boundary = span.attributes.get("axm.observation.boundary");
      const mode = span.attributes.get("axm.observation.mode");
      const targetName = span.attributes.get("axm.projection.name");
      const directory = span.attributes.get("axm.projection.directory");
      const contributor = span.attributes.get("axm.hook.contributor-root");
      const hookInput = span.attributes.get("axm.hook.configuration-root");
      const entry = span.attributes.get("axm.native.workspace-entry");
      const ownedClaim =
        span.name === "axm.native.claim" && typeof entry === "string"
          ? { workspaceEntry: privateId(entry), claimHeld: heldClaims.has(span.spanId) }
          : undefined;
      const projection =
        span.name === "axm.publish.skill-artifact" &&
        typeof targetName === "string" &&
        typeof directory === "string"
          ? {
              candidate: privateId(targetName),
              directory: materialName(path.resolve(workspace, directory)),
            }
          : undefined;
      const attempt = span.attributes.get("axm.knowledge.capture-attempt");
      const candidate = materialOf(span);
      const aliasSource = span.attributes.get("axm.instructions.source");
      const aliasTarget = span.attributes.get("axm.instructions.target");
      spans.push({
        ...projection,
        ...(span.name === "Hook.confirmConfigurationInput" && typeof hookInput === "string"
          ? { directory: materialName(path.resolve(workspace, hookInput)) }
          : {}),
        ...(span.name === "SetActivation.confirmHookContributors" && typeof contributor === "string"
          ? { directory: materialName(path.resolve(workspace, contributor)) }
          : {}),
        ...(span.name === "Instructions.publishAlias" &&
        typeof aliasSource === "string" &&
        typeof aliasTarget === "string"
          ? {
              instructionSource: materialName(path.resolve(workspace, aliasSource)),
              instructionTarget: materialName(path.resolve(workspace, aliasTarget)),
            }
          : {}),
        ...ownedClaim,
        ...(typeof attempt === "number" && Number.isInteger(attempt) ? { attempt } : {}),
        name: span.name,
        spanId: span.spanId,
        ...(typeof boundary === "string" ? { boundary } : {}),
        ...(typeof mode === "string" ? { mode } : {}),
        ...(typeof candidate === "string" ? { candidate } : {}),
      });
      span = Option.getOrUndefined(span.parent);
    }
    const local = spans.find((item) => item.name === "SourceHostProviders.captureLocalPackage");
    if (local && payload) {
      let capture = localCaptures.get(local.spanId);
      if (!capture && primitive === "readdir") {
        capture = { root: absolute, inputs: [], copied: new Set() };
        localCaptures.set(local.spanId, capture);
      }
      if (capture)
        capture.inputs.push({ relative: path.relative(capture.root, absolute), span: local });
    }
    const stack =
      !isDocument && !isSentinel
        ? []
        : (new Error().stack ?? "")
            .split("\n")
            .slice(1, 13)
            .map((line) => {
              const match = /(?:packages|apps|benchmarks|node_modules)\/[^():\n]+:\d+:\d+/u.exec(
                line,
              );
              return match?.[0] ?? line.trim().replace(/\(.*\)/u, "(runtime)");
            });
    const identity =
      fiber === undefined
        ? {}
        : {
            unit: privateId(Option.getOrUndefined(Context.getOption(fiber.context, unit))?.unitId),
            closure: privateId(Context.get(fiber.context, closure)),
          };
    const tree = fiber && Context.get(fiber.context, selectedTree);
    const withinTree =
      tree && (absolute === tree.directory || absolute.startsWith(tree.directory + path.sep));
    const event: NativeRead = {
      ...(withinTree ? { treeOperand: tree.id, treeRoot: absolute === tree.directory } : {}),
      ...identity,
      target: name,
      operation,
      sequence: mutations.length,
      ordinal: ++readOrdinal,
      nativeOrigin: selectedNativeOrigin(fiber),
      verifiedFileLock:
        !spans.some((s) => s.name === "axm.native.claim") &&
        spans.some(
          (s) => s.name === "axm.native.file-lock" && lockedEntries.get(s.spanId)?.has(absolute),
        ),
      completedHookChildren,
      mutation: mutationVersions.get(absolute) ?? 0,
      scope: currentScope(fiber),
      holder: nativeExists(holder),
      spans,
      stack,
    };
    if (primitive === "readFile" || primitive === "readdir") {
      const corpus = spans.some(
        (span) =>
          span.name === "KnowledgeCorpus.capture" || span.name === "KnowledgeCorpus.confirm",
      );
      onRead = (value, error) => {
        event.outcome =
          error == null
            ? "present"
            : typeof error === "object" && "code" in error && error.code === "ENOENT"
              ? "missing"
              : "failure";
        if (primitive === "readdir" && error == null && Array.isArray(value) && event.holder) {
          const publication = spans.find(
            (s) => s.name === "axm.publish.skill-artifact" && s.directory === name,
          );
          const leaf =
            publication?.candidate &&
            value.find(
              (item: unknown) =>
                typeof item === "string" && privateId(item) === publication.candidate,
            );
          const entry =
            typeof leaf === "string" ? materialName(path.join(absolute, leaf)) : undefined;
          if (entry) {
            event.listedSkillEntry = entry;
            const claim = spans.find((s) => s.name === "axm.native.claim");
            const granted = claim && claimGrants.grant(claim.spanId);
            if (granted) event.spellingGrant = { ...granted, observed: firstWork.markBoundary() };
          }
        }
        if (
          external !== undefined &&
          primitive === "readdir" &&
          error == null &&
          Array.isArray(value)
        ) {
          const listing = extractedPackages.listing(absolute, value);
          const root = listing && selectedTreeEntry(listing.root);
          if (listing && root) event.extractedDirectory = { root, state: listing.state };
        }
        if (
          error == null &&
          (typeof value === "string" || value instanceof Uint8Array) &&
          event.unit &&
          name.endsWith("/src/SKILL.md") &&
          spans.some((s) => s.name === "axm.publish.directory-readback")
        ) {
          const writer = spans.find((s) => s.name === "SkillManager.materializeInstall");
          if (writer) publishedSkillReads.set(ownerKey(event.unit, event.closure), writer.spanId);
        }
        if (
          primitive === "readdir" &&
          error == null &&
          Array.isArray(value) &&
          event.holder &&
          spans.some((s) => s.name === "axm.projection.inspect-sibling-skill-packages")
        ) {
          const published = mutations
            .slice(0, event.sequence)
            .reverse()
            .find(
              (m) =>
                m.operation === "rename" &&
                m.unit === event.unit &&
                m.closure === event.closure &&
                m.targets.length === 2 &&
                m.targets[0] === m.targets[1] + ".axm-staging" &&
                m.targets[1]?.slice(0, m.targets[1].lastIndexOf("/")) === name,
            )?.targets[1];
          if (
            published &&
            value.some(
              (entry: unknown) =>
                entry !== null &&
                typeof entry === "object" &&
                "name" in entry &&
                entry.name === published.slice(published.lastIndexOf("/") + 1) &&
                "isDirectory" in entry &&
                typeof entry.isDirectory === "function" &&
                entry.isDirectory(),
            )
          )
            event.listedPublishedSkill = published;
        }
        const rollback = spans.find(
          (s) =>
            s.name === "axm.publish.snapshot" ||
            s.name === "axm.rollback.restore" ||
            s.name === "axm.rollback.verify",
        );
        if (rollback && event.holder && error == null) {
          const key = rollbackKey(rollback.spanId, absolute);
          const inode = rollbackStatuses.get(key);
          const answer = rollbackAnswer(primitive, value);
          rollbackStatuses.delete(key);
          if (inode && answer) {
            event.rollbackInode = inode;
            event.answer = answer;
            if (rollback.name === "axm.rollback.verify")
              comparedReads.set(rollbackKey(rollback.spanId, name), event);
          }
        }
        if (corpus && (typeof value === "string" || value instanceof Uint8Array))
          event.answer = hash("sha256", value, "hex");
        return event.ordinal;
      };
    }
    if (isDocument) documentReads.push(event);
    if (isSentinel)
      instructionVisits.push(
        instructionFixture ? { ...event, fixtureState: instructionFixtureState() } : event,
      );
    if (payload && !isDocument && !isSentinel) workspaceReads.push(event);
  }
  const entry = operands.get(name) ?? {};
  const nativeOperation = pathOnly ? operation + "(O_PATH)" : operation;
  entry[nativeOperation] = (entry[nativeOperation] ?? 0) + 1;
  operands.set(name, entry);
  if (operation === "readdir" || operation === "readdirSync" || operation === "promises.readdir") {
    directories++;
    if (project) workspaceListings++;
    if (absolute === sentinel) visits.push(nativeExists(holder) ? "locked" : "unlocked");
  }
  return onRead;
};

const recording = <Port extends (...args: never[]) => unknown>(
  operation: string,
  original: Port,
): Port =>
  new Proxy(original, {
    apply(target, receiver, args: unknown[]) {
      const onRead = record(operation, args[0], args[1]);
      const targetPath = args[0];
      const filePath =
        targetPath instanceof URL && targetPath.protocol === "file:"
          ? fileURLToPath(targetPath)
          : targetPath;
      const primitive = operation.replace(/^promises\./u, "").replace(/Sync$/u, "");
      const pathOnly = primitive === "open" && isPathOnly(args[1]);
      const fiber = operation === "promises.stat" ? Fiber.getCurrent() : undefined;
      const previous = fiber && openedIdentity.get(fiber);
      if (fiber && previous) openedIdentity.delete(fiber);
      const metadata = pathOnly || metadataOperations.has(primitive);
      // The runtime scratch directory is a stable lock operand. Its children
      // and payloads remain outside the public workspace material screen.
      const operandName = metadata ? directoryName : materialName;
      const name =
        typeof filePath === "string"
          ? (operandName(path.resolve(filePath)) ?? selectedTreeEntry(path.resolve(filePath)))
          : undefined;
      const claimTable =
        primitive === "readFile" && typeof filePath === "string" && claimGrants.isTable(filePath);
      const backup = !name && typeof filePath === "string" ? copyMember(filePath) : undefined;
      const at =
        (name !== undefined || claimTable || backup) &&
        (metadata || primitive === "readFile" || primitive === "readdir")
          ? firstContext()
          : undefined;
      if (!at || (name === undefined && !backup && !(claimTable && at.claimStage === "acquire")))
        return Reflect.apply(target, receiver, args);
      const argument = args[1];
      const option =
        typeof argument === "number" || typeof argument === "string"
          ? String(argument)
          : typeof argument === "object" && argument !== null
            ? JSON.stringify(
                ["bigint", "encoding", "throwIfNoEntry"].map((key) => Reflect.get(argument, key)),
              )
            : "";
      const absolute = typeof filePath === "string" ? path.resolve(filePath) : undefined;
      if (metadata && absolute !== undefined && !mutationVersions.has(absolute))
        mutationVersions.set(absolute, 0);
      const version = absolute === undefined ? undefined : mutationVersions.get(absolute);
      const started = metadata
        ? {
            ...at,
            documentClaim:
              at.documentUse === "rollback" && name
                ? acquiredTargets.get(JSON.stringify([at.unit, at.closure, name]))
                : undefined,
            gitDirectory:
              absolute && operation === "statSync" && at.gitSubcommand
                ? firstWork.identity(absolute)
                : undefined,
            claimRelation:
              absolute === undefined ? undefined : relationToClaim(absolute, at.claimOperation),
            sites: nativeCallSites(),
            version,
          }
        : at;
      const completed = (error: unknown, value: unknown) => {
        if (claimTable && at.claimStage === "acquire") {
          if (error == null && at.claimOperation && typeof filePath === "string") {
            claimGrants.read(at.claimOperation, filePath, value);
            const target = claimOperands.get(at.claimOperation);
            const entry = target && materialName(target);
            if (workspace && target && entry)
              claimGrants.confirm(
                at.claimOperation,
                target,
                entry,
                path.join(workspace, ".axm"),
                process.pid,
                (file) => {
                  try {
                    return nativeLstat(file).isFile() && nativeRealPath(file) === file
                      ? readWitness(file)
                      : undefined;
                  } catch {
                    return undefined;
                  }
                },
              );
          }
          if (error == null && (typeof value === "string" || value instanceof Uint8Array))
            nativeClaims++;
          // A newly established table has no bytes yet. The subsequent admission span can run
          // only after its successful lock acquisition and first publication.
          if (
            at.claimOperation &&
            (error == null ||
              (typeof error === "object" && "code" in error && error.code === "ENOENT"))
          )
            heldClaims.add(at.claimOperation);
          return;
        }
        const pass = at.restoration ?? (at.snapshotStage === "capture" ? at.snapshot : undefined);
        if (at.holder && pass && absolute && error == null) {
          const key = rollbackKey(pass, absolute);
          if (primitive === "lstat" && value && typeof value === "object") {
            const fields = ["dev", "ino", "birthtimeMs", "mode"].map((field) =>
              Reflect.get(value, field),
            );
            if (
              fields.every((field) => typeof field === "bigint" || typeof field === "number") &&
              String(fields[1]) !== "0"
            )
              rollbackStatuses.set(key, firstWork.identity(fields.map(String).join("/")));
          } else if (backup) {
            const live = comparedReads.get(rollbackKey(pass, backup.operand));
            const inode = rollbackStatuses.get(key);
            const answer = rollbackAnswer(primitive, value);
            if (
              live &&
              inode &&
              answer &&
              live.operation.replace(/^promises\./u, "").replace(/Sync$/u, "") === primitive
            ) {
              live.rollbackBackup = {
                ...backup,
                inode,
                answer,
                donor: firstWork.identity(absolute),
              };
              comparedReads.delete(rollbackKey(pass, backup.operand));
              rollbackStatuses.delete(key);
            }
          }
        }
        if (name === undefined) return;
        const ordinal = onRead?.(value, error);
        if (at.linkCensus && primitive === "readdir" && error == null && Array.isArray(value)) {
          const links = new Set<string>();
          const entries: ReadonlyArray<unknown> = value;
          for (const entry of entries)
            if (
              typeof entry === "object" &&
              entry !== null &&
              "name" in entry &&
              typeof entry.name === "string" &&
              "isSymbolicLink" in entry &&
              typeof entry.isSymbolicLink === "function" &&
              entry.isSymbolicLink()
            )
              links.add(entry.name);
          typedLinkNames.set(name, { id: at.linkCensus.id, links });
        }
        const listed =
          at.linkCensus && primitive === "readlink"
            ? typedLinkNames.get(path.posix.dirname(name))
            : undefined;
        if (at.directoryStage || at.directoryVerification)
          directoryPublications.observe({ ...at, version }, primitive, name, value, error);
        const { snapshot, snapshotEntry, snapshotStage } = at;
        let entryKind: EntryKind | undefined;
        if (snapshot && snapshotEntry) {
          if (name === snapshotEntry) {
            if (primitive === "lstat") {
              if (error && typeof error === "object" && "code" in error && error.code === "ENOENT")
                entryKind = "missing";
              else if (value && typeof value === "object") {
                for (const [test, kind] of [
                  ["isFile", "file"],
                  ["isDirectory", "directory"],
                  ["isSymbolicLink", "link"],
                ] as const) {
                  const method = Reflect.get(value, test);
                  if (typeof method === "function" && Reflect.apply(method, value, []))
                    entryKind = kind;
                }
              }
            }
            if (snapshotStage === "capture" || snapshotStage === "recheck") {
              if (entryKind === "missing") preimageMaterials.set(snapshot, entryKind);
              if (error == null) {
                if (
                  primitive === "readFile" &&
                  (value instanceof Uint8Array || typeof value === "string")
                )
                  preimageMaterials.set(snapshot, "file");
                else if (primitive === "readdir" && Array.isArray(value))
                  preimageMaterials.set(snapshot, "directory");
                else if (
                  primitive === "readlink" &&
                  (typeof value === "string" || value instanceof Uint8Array)
                )
                  preimageMaterials.set(snapshot, "link");
              }
            }
          } else if (
            snapshotStage === "ancestors" &&
            snapshotEntry.startsWith(name.endsWith("/") ? name : name + "/") &&
            error == null &&
            (primitive === "lstat" || primitive === "realpath")
          )
            observedAncestors.add(snapshot);
        }
        let nativeOperation = pathOnly ? operation + "(O_PATH)" : operation;
        const answer = metadata
          ? metadataAnswer(pathOnly && error == null ? "path-handle" : value, error)
          : "";
        if (previous && error == null && previous.path === absolute && previous.answer === answer) {
          const counts = operands.get(name);
          if (counts && counts[operation]) {
            counts[operation]--;
            if (counts[operation] === 0) delete counts[operation];
            nativeOperation = operation + "(O_PATH)";
            counts[nativeOperation] = (counts[nativeOperation] ?? 0) + 1;
          }
        }
        if (metadata)
          firstWork.metadata(
            nativeOperation,
            name,
            JSON.stringify([option, firstWork.identity(String(filePath))]),
            answer,
            {
              ...started,
              entryKind,
              selectedEntryIsLink:
                at.selectingSkillEntries &&
                primitive === "lstat" &&
                value &&
                typeof value === "object" &&
                "isSymbolicLink" in value &&
                typeof value.isSymbolicLink === "function"
                  ? value.isSymbolicLink() === true
                  : undefined,
              listedNativeLink:
                listed !== undefined && listed.id === at.linkCensus?.id
                  ? listed.links.has(path.posix.basename(name))
                  : undefined,
              nativeLinkReferent:
                primitive === "readlink" &&
                typeof value === "string" &&
                typeof filePath === "string" &&
                error == null
                  ? materialName(path.resolve(path.dirname(filePath), value))
                  : undefined,
              observedAncestor:
                snapshotStage === "verify" && snapshot && observedAncestors.has(snapshot)
                  ? true
                  : undefined,
              nativeStatus:
                error == null
                  ? "success"
                  : typeof error === "object" && "code" in error && typeof error.code === "string"
                    ? error.code
                    : "failure",
            },
          );
        else if (error === undefined || error === null) {
          if (primitive === "readdir" && Array.isArray(value)) firstWork.listed(name, at);
          else firstWork.material(name, value, ordinal);
        }
      };
      if (!operation.startsWith("promises.") && !operation.endsWith("Sync")) {
        const callback = args.at(-1);
        if (typeof callback === "function")
          args[args.length - 1] = function (this: unknown, error: unknown, ...values: unknown[]) {
            completed(error, values[0]);
            return Reflect.apply(callback, this, [error, ...values]);
          };
        return Reflect.apply(target, receiver, args);
      }
      try {
        const result: unknown = Reflect.apply(target, receiver, args);
        if (result instanceof Promise)
          return result.then(
            (value: unknown) => {
              completed(undefined, value);
              return value;
            },
            (error: unknown) => {
              completed(error, undefined);
              throw error;
            },
          );
        completed(undefined, result);
        return result;
      } catch (error) {
        completed(error, undefined);
        throw error;
      }
    },
  });

for (const name of [
  "readdir",
  "readFile",
  "open",
  "readlink",
  "realpath",
  "access",
  "stat",
  "lstat",
] as const) {
  Object.defineProperty(fs.promises, name, {
    value: recording("promises." + name, fs.promises[name]),
  });
}
Object.defineProperty(fs.promises, "open", { value: observePathHandles(fs.promises.open) });
for (const name of [
  "readdir",
  "readdirSync",
  "readFile",
  "readFileSync",
  "open",
  "openSync",
  "access",
  "accessSync",
  "existsSync",
  "lstat",
  "lstatSync",
  "stat",
  "statSync",
  "realpath",
  "realpathSync",
  "readlink",
  "readlinkSync",
] as const) {
  Object.defineProperty(fs, name, { value: recording(name, fs[name]) });
}
// Advance only after a successful mutation resolves at the native callback. Temporary staging
// files do not advance the evidence for a committed path until their actual rename succeeds.
const changedOperands = (operation: string, args: ReadonlyArray<unknown>) => {
  const targets =
    operation === "rename"
      ? [args[0], args[1]]
      : operation === "symlink" || operation === "copyFile"
        ? [args[1]]
        : [args[0]];
  const operands = targets.flatMap((value) =>
    typeof value === "string" ? [path.resolve(value)] : [],
  );
  const subtree = operation === "rename" || operation === "rm" || operation === "rmdir";
  const watched = subtree
    ? [...mutationVersions.keys()].filter((file) =>
        operands.some((parent) => file === parent || file.startsWith(parent + path.sep)),
      )
    : operands.filter((file) => mutationVersions.has(file));
  const directories = operands.flatMap((file) =>
    observedDirectories.has(path.dirname(file)) ? [{ file, before: nativeExists(file) }] : [],
  );
  return () =>
    new Set([
      ...watched,
      ...directories
        .filter((entry) => nativeExists(entry.file) !== entry.before)
        .map((entry) => path.dirname(entry.file)),
    ]);
};
const mutating = <Port extends (...args: never[]) => unknown>(
  operation: string,
  original: Port,
  style: "callback" | "promise" | "sync",
) =>
  new Proxy(original, {
    apply(fn, receiver, args: unknown[]) {
      const changed = changedOperands(operation, args);
      const mutationOperands =
        operation === "rename"
          ? [args[0], args[1]]
          : operation === "copyFile" || operation === "symlink"
            ? [args[1]]
            : [args[0]];
      const targets = mutationOperands.flatMap((value) =>
        typeof value === "string"
          ? ((operation === "mkdir" || operation === "rmdir" ? directoryName : materialName)(
              path.resolve(value),
            ) ?? [])
          : [],
      );
      const nativeState = (target: unknown) => {
        if (typeof target !== "string") return undefined;
        const stat = nativeLstat(target, { bigint: true, throwIfNoEntry: false });
        return stat
          ? [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join("/")
          : undefined;
      };
      const scratch =
        (operation === "chmod" || operation === "mkdir" || operation === "symlink") &&
        mutationOperands.find(
          (name): name is string =>
            typeof name === "string" &&
            /(?:^|[/\\])axm-acquired-path-[^/\\]+(?:[/\\]|$)/u.test(name),
        );
      let capturing: AnySpan | undefined = scratch ? Fiber.getCurrent()?.cache.span : undefined;
      while (
        capturing?._tag === "Span" &&
        capturing.name !== "SourceHostProviders.captureLocalPackage"
      )
        capturing = Option.getOrUndefined(capturing.parent);
      const capture = capturing?._tag === "Span" ? localCaptures.get(capturing.spanId) : undefined;
      const before = mutationOperands.map(nativeState);
      const holderWrite = operation === "writeFile" && args[0] === lockDirectories.holder;
      const lockTransition =
        holderWrite ||
        ((operation === "mkdir" || operation === "rmdir") &&
          (targets[0] === "<workspace>/.axm" || targets[0] === "<workspace>/.axm/tmp"))
          ? firstContext()?.lockTransition
          : undefined;
      const removal =
        operation === "rmdir" && lockTransition && typeof args[0] === "string"
          ? lockDirectories.removing(lockTransition, path.resolve(args[0]))
          : undefined;
      const fiber = targets.length ? Fiber.getCurrent() : undefined;
      let skillOutput: string | undefined;
      let skillInvocation: string | undefined;
      let fileWriteLock: string | undefined;
      let aliasWriter: string | undefined;
      let instructionStage: string | undefined;
      let reconciliation: string | undefined;
      const changedFile =
        operation === "writeFile" ? args[0] : operation === "rename" ? args[1] : undefined;
      if (targets.length) {
        let frame: AnySpan | undefined = fiber?.cache.span;
        while (frame?._tag === "Span") {
          if (frame.name === "axm.publish.skill-artifact" && operation === "symlink") {
            const folder = frame.attributes.get("axm.projection.directory");
            const name = frame.attributes.get("axm.projection.name");
            if (typeof folder === "string" && typeof name === "string")
              skillOutput = path.resolve(workspace, folder, name);
          }
          if (skillOutput && frame.name === "SkillManager.materializeInstall")
            skillInvocation = frame.spanId;
          if (
            frame.name === "axm.native.file-lock" &&
            typeof changedFile === "string" &&
            lockedEntries.get(frame.spanId)?.has(path.resolve(changedFile))
          )
            fileWriteLock ??= frame.spanId;
          if (frame.name === "Instructions.publishAlias") aliasWriter = frame.spanId;
          if (
            frame.name === "Instructions.publishOutputs" ||
            frame.name === "Instructions.transition"
          )
            instructionStage ??= frame.name;
          if (frame.name === "Instructions.reconcile") {
            reconciliation = frame.spanId;
            break;
          }
          frame = Option.getOrUndefined(frame.parent);
        }
      }
      let retiring: AnySpan | undefined =
        operation === "mkdtemp" ? Fiber.getCurrent()?.cache.span : undefined;
      while (retiring?._tag === "Span" && retiring.name !== "axm.publish.retire-native")
        retiring = Option.getOrUndefined(retiring.parent);
      let creating: AnySpan | undefined = operation === "mkdir" ? fiber?.cache.span : undefined;
      while (creating?._tag === "Span" && creating.name !== "axm.publish.create-native-directory")
        creating = Option.getOrUndefined(creating.parent);
      const registryTemporary =
        operation === "mkdtemp" &&
        typeof args[0] === "string" &&
        path.basename(args[0]) === "axm-registry-package-";
      const extractionStage = registryTemporary ? firstContext()?.registryStage : undefined;
      const stagedClaim = (() => {
        if (
          operation !== "rename" ||
          typeof args[0] !== "string" ||
          typeof args[1] !== "string" ||
          !claimGrants.isTable(args[1])
        )
          return undefined;
        const at = firstContext();
        if (at?.claimStage !== "acquire" || !at.claimOperation) return undefined;
        const target = claimOperands.get(at.claimOperation);
        const entry = target && materialName(target);
        if (!target || !entry) return undefined;
        try {
          const stat = nativeLstat(args[0], { bigint: true });
          if (!stat.isFile()) return undefined;
          return {
            claim: at.claimOperation,
            target,
            entry,
            from: args[0],
            to: args[1],
            stat,
            bytes: readWitness(args[0]),
          };
        } catch {
          return undefined;
        }
      })();
      const committed = (result?: unknown) => {
        if (holderWrite && lockTransition)
          lockDirectories.stamped(lockTransition, lockDirectories.holder, args[1]);
        if (stagedClaim) {
          const entry = nativeLstat(stagedClaim.to, { bigint: true, throwIfNoEntry: false });
          if (
            entry?.isFile() &&
            entry.dev === stagedClaim.stat.dev &&
            entry.ino === stagedClaim.stat.ino &&
            entry.size === stagedClaim.stat.size &&
            entry.mtimeNs === stagedClaim.stat.mtimeNs
          )
            claimGrants.published(
              stagedClaim.claim,
              stagedClaim.from,
              stagedClaim.to,
              stagedClaim.bytes,
              stagedClaim.target,
              stagedClaim.entry,
            );
        }
        if (
          operation === "writeFile" &&
          typeof args[0] === "string" &&
          args[0].includes("axm-registry-package-")
        ) {
          const size = nativeLstat(args[0], { throwIfNoEntry: false });
          if (size?.isFile()) extractedPackages.written(args[0], size.size);
        }
        if (operation === "mkdtemp") {
          const prefix = args[0];
          if (
            registryTemporary &&
            typeof prefix === "string" &&
            typeof result === "string" &&
            nativeLstat(result, { throwIfNoEntry: false })?.isDirectory()
          ) {
            const root = extractedPackages.allocated(prefix, result, extractionStage);
            if (root) externalTrees.add(root);
          }
          if (
            typeof prefix === "string" &&
            path.basename(prefix) === "axm-rollback-" &&
            typeof result === "string" &&
            result.startsWith(prefix)
          )
            rollbackDirectories.add(path.resolve(result));
          if (
            retiring?._tag === "Span" &&
            typeof result === "string" &&
            typeof prefix === "string" &&
            path.basename(prefix) === ".axm-retired-" &&
            result.startsWith(prefix) &&
            nativeLstat(result, { throwIfNoEntry: false })?.isDirectory()
          ) {
            const parent = path.dirname(result);
            if (observedDirectories.has(parent))
              mutationVersions.set(parent, (mutationVersions.get(parent) ?? 0) + 1);
            mutations.push({
              operation,
              targets: [materialName(result) ?? "<private-quarantine>"],
              retirement: retiring.spanId,
              unit: undefined,
              closure: undefined,
            });
          }
          return;
        }
        if (capture && scratch && nativeExists(scratch)) {
          const relative = scratch.split(/(?:^|[/\\])axm-acquired-path-[^/\\]+[/\\]?/u).at(-1);
          if (relative !== undefined) capture.copied.add(relative);
        }
        const after = mutationOperands.map(nativeState);
        if (after.every((state, i) => state === before[i])) return;
        const entryAt = (state: string | undefined) => state?.split("/", 2).join("/");
        const changedDirectories = mutationOperands.flatMap((target, i) =>
          typeof target === "string" && entryAt(before[i]) !== entryAt(after[i])
            ? (materialName(path.dirname(path.resolve(target))) ?? [])
            : [],
        );
        for (const file of changed())
          mutationVersions.set(file, (mutationVersions.get(file) ?? 0) + 1);
        // Compare only the exact link the native writer actually created. Resolve its real
        // referent so an unrelated entry, copy, or staging rename cannot justify rereading a package.
        let skillSource: string | undefined;
        if (
          skillInvocation &&
          skillOutput &&
          typeof args[1] === "string" &&
          path.resolve(args[1]) === skillOutput
        ) {
          try {
            skillSource = materialName(nativeRealPath(skillOutput));
          } catch {
            /* A dangling or replaced link proves no source. */
          }
        }
        const exclusiveMkdir =
          creating?._tag === "Span" &&
          before[0] === undefined &&
          after[0] !== undefined &&
          !(
            typeof args[1] === "object" &&
            args[1] !== null &&
            Reflect.get(args[1], "recursive") === true
          )
            ? creating.spanId
            : undefined;
        if (exclusiveMkdir && lockTransition && typeof args[0] === "string")
          lockDirectories.created(lockTransition, exclusiveMkdir, path.resolve(args[0]));
        const writeFlags = args[2];
        const createdExclusiveFile =
          operation === "writeFile" &&
          before[0] === undefined &&
          typeof writeFlags === "object" &&
          writeFlags !== null &&
          Reflect.get(writeFlags, "flag") === "wx";
        const symlinkSource =
          operation === "symlink" && typeof args[0] === "string" && typeof args[1] === "string"
            ? materialName(path.resolve(path.dirname(args[1]), args[0]))
            : undefined;
        if (targets.length)
          mutations.push({
            operation,
            targets,
            ...(createdExclusiveFile ? { createdExclusiveFile: true } : {}),
            ...(symlinkSource ? { symlinkSource } : {}),
            ...(changedDirectories.length ? { changedDirectories } : {}),
            ...(removal && after[0] === undefined ? { releasedLockDirectory: removal } : {}),
            ...(exclusiveMkdir
              ? { directoryCreation: exclusiveMkdir, transaction: currentTransactionId(fiber) }
              : {}),
            ...(skillInvocation && skillSource
              ? { skillPlacement: { invocation: skillInvocation, source: skillSource } }
              : {}),
            ...(fileWriteLock ? { fileWriteLock } : {}),
            ...(aliasWriter ? { aliasWriter } : {}),
            ...(instructionStage && reconciliation ? { instructionStage, reconciliation } : {}),
            unit:
              fiber &&
              privateId(Option.getOrUndefined(Context.getOption(fiber.context, unit))?.unitId),
            closure: fiber && privateId(Context.get(fiber.context, closure)),
          });
      };
      if (style === "callback") {
        const callback = args.at(-1);
        if (typeof callback === "function")
          args[args.length - 1] = function (this: unknown, error: unknown, ...values: unknown[]) {
            if (error === null || error === undefined) committed(values[0]);
            return Reflect.apply(callback, this, [error, ...values]);
          };
      }
      const result: unknown = Reflect.apply(fn, receiver, args);
      if (style === "promise" && result instanceof Promise)
        return result.then((value: unknown) => {
          committed(value);
          return value;
        });
      if (style === "sync") committed(result);
      return result;
    },
  });
// A real copy into an allocated journal also witnesses a version-confirmed
// preimage that did not reopen the original file. Persist only its public target.
const backupEntry = (file: string) => {
  try {
    const info = nativeLstat(file, { bigint: true, throwIfNoEntry: false });
    if (!info || !(info.isFile() || info.isDirectory())) return undefined;
    return {
      kind: info.isFile() ? ("file" as const) : ("directory" as const),
      version: [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs, info.mode].join("/"),
    };
  } catch {
    return undefined;
  }
};
fs.cp = new Proxy(fs.cp, {
  apply(copy, receiver, args: unknown[]) {
    const [from, to] = args,
      callback = args.at(-1);
    if (
      typeof from !== "string" ||
      typeof to !== "string" ||
      typeof callback !== "function" ||
      !rollbackDirectories.has(path.resolve(path.dirname(to))) ||
      !/^\d+\.snap$/u.test(path.basename(to))
    )
      return Reflect.apply(copy, receiver, args);
    const at = firstContext();
    const source = path.resolve(from);
    const earlier = rollbackDonors.get(source);
    const sourceEntry = backupEntry(source);
    const entry =
      earlier && earlier.version === sourceEntry?.version ? earlier.entry : materialName(source);
    if (
      source === path.resolve(to) ||
      !entry ||
      !sourceEntry ||
      !at?.holder ||
      (!at.unit && !at.closure) ||
      !at.snapshotClaim ||
      !at.snapshot ||
      at.snapshotEntry !== entry
    )
      return Reflect.apply(copy, receiver, args);
    const snapshot = at.snapshot;
    args[args.length - 1] = function (this: unknown, error: unknown, ...rest: unknown[]) {
      if (error == null) {
        const destination = backupEntry(to);
        if (
          destination?.kind === sourceEntry.kind &&
          backupEntry(source)?.version === sourceEntry.version
        ) {
          if (destination.kind === "directory" && entry === materialName(source))
            copiedTrees.set(path.resolve(to), { snapshot, root: entry });
          rollbackDonors.set(path.resolve(to), { entry, version: destination.version });
          savedSnapshots.set(snapshot, {
            entry,
            kind: destination.kind,
            completed: firstWork.markBoundary(),
          });
        }
      }
      return Reflect.apply(callback, this, [error, ...rest]);
    };
    return Reflect.apply(copy, receiver, args);
  },
});
for (const name of [
  "writeFile",
  "rename",
  "unlink",
  "symlink",
  "mkdir",
  "rmdir",
  "rm",
  "chmod",
  "mkdtemp",
  "copyFile",
] as const) {
  Object.defineProperty(fs, name, { value: mutating(name, fs[name], "callback") });
  Object.defineProperty(fs.promises, name, { value: mutating(name, fs.promises[name], "promise") });
  const syncName = `${name}Sync` as const;
  Object.defineProperty(fs, syncName, { value: mutating(name, fs[syncName], "sync") });
}
// Bun and Node differ here: Bun's named builtin exports keep their original
// bindings after the default object changes. Rebind them to the same native
// forwarding functions so the Effect Node filesystem's callback reads count.
// The bytes are compared after a real external child exits; a trace re-label alone cannot authorize the reread.
const nativeSpawn = childProcess.spawn;
Object.defineProperty(childProcess, "spawn", {
  value: new Proxy(nativeSpawn, {
    apply(original, receiver, args) {
      let span: AnySpan | undefined = Fiber.getCurrent()?.cache.span;
      while (span?._tag === "Span" && span.name !== "Hook.externalFixture")
        span = Option.getOrUndefined(span.parent);
      const gitArgs = Array.isArray(args[1]) ? args[1] : undefined;
      const gitOp =
        typeof args[0] === "string" &&
        path.basename(args[0]).replace(/\.exe$/iu, "") === "git" &&
        gitArgs?.find(
          (value: unknown) =>
            typeof value === "string" &&
            ["ls-remote", "remote", "clone", "fetch", "upload-pack"].includes(value),
        );
      const at = gitOp && firstContext();
      const child: ReturnType<typeof nativeSpawn> = Reflect.apply(original, receiver, args);
      if (at && typeof gitOp === "string") {
        const options = args[2];
        const env: unknown =
          typeof options === "object" && options !== null && "env" in options
            ? options.env
            : process.env;
        const transport =
          typeof env === "object" && env !== null
            ? Object.entries(env)
                .filter(([name]) =>
                  /^(?:GIT_|SSH_|HOME$|XDG_CONFIG_HOME$|GH_TOKEN$|GITHUB_TOKEN$)/u.test(name),
                )
                .sort()
            : [];
        const cwd =
          typeof options === "object" && options !== null && "cwd" in options
            ? String(options.cwd)
            : process.cwd();
        const key = JSON.stringify([gitArgs, cwd, transport]);
        const subcommand = gitOp === "remote" || gitOp === "ls-remote" ? gitOp : undefined;
        const processContext = {
          ...at,
          gitSubcommand: subcommand,
          gitDirectory:
            subcommand && typeof cwd === "string"
              ? firstWork.identity(path.resolve(cwd))
              : undefined,
        };
        child.once("error", () => firstWork.provider("git", gitOp, key, "failure", processContext));
        child.once("exit", (code) =>
          firstWork.provider("git", gitOp, key, String(code), processContext),
        );
      }
      if (span?._tag === "Span")
        child.once("exit", () => {
          completedHookChildren++;
        });
      return child;
    },
  }),
});
mock.module("node:child_process", () => ({ ...childProcess, default: childProcess }));
publicationClaim = observeRegistryPublicationLocks(fs, process.env["AXM_WORKSPACE_FIXTURE_ROOT"]);
observeRegistryArchiveReads(fs, process.env["AXM_WORKSPACE_FIXTURE_ROOT"], firstContext, firstWork);
mock.module("node:fs", () => ({ ...fs, default: fs }));
mock.module("node:fs/promises", () => ({ ...fs.promises, default: fs.promises }));
await installNativeWorkProbe(mock.module, firstWork, firstContext);
if (process.env["AXM_WORKSPACE_DEMAND_CHALLENGE"] === "1") {
  if (process.env["AXM_WORKSPACE_WORK_DETAIL"] === "1") {
    const url = new URL(
      "../packages/core/workspace-kernel/src/workspace-state/workspace/rendered-files.ts",
      import.meta.url,
    ).href;
    const module: Record<string, unknown> = await import(url);
    const generation = new URL(
      "../packages/core/workspace-kernel/src/projection/generation.ts",
      import.meta.url,
    ).href;
    const projection: Record<string, unknown> = await import(generation);
    const output = projection["projectionOutputDigest"];
    if (typeof output !== "function") throw new Error("Missing projection output digest");
    mock.module(generation, () => ({
      ...projection,
      projectionOutputDigest: new Proxy(output, {
        apply(fn, receiver, args) {
          const effect: unknown = Reflect.apply(fn, receiver, args);
          const source: unknown = args[1];
          // The writer supplies its actual admitted target, region and role. The recorder
          // independently checks the precise returned bytes and matching native operand.
          if (!Effect.isEffect(effect) || typeof source !== "string" || !source.startsWith("["))
            return effect;
          let key: unknown;
          try {
            key = JSON.parse(source);
          } catch {
            return effect;
          }
          if (
            !Array.isArray(key) ||
            key.length !== 3 ||
            typeof key[0] !== "string" ||
            key[1] !== "rules" ||
            key[2] !== "current"
          )
            return effect;
          const operand = materialName(key[0]);
          return operand
            ? Effect.provideService(effect, selectedProjectionText, operand + "#rules-region")
            : effect;
        },
      }),
    }));
    const method = module["computeSourceHash"];
    if (typeof method !== "function") throw new Error("Missing explicit content hash reader");
    mock.module(url, () => ({
      ...module,
      computeSourceHash: new Proxy(method, {
        apply(fn, receiver, args) {
          const read: unknown = Reflect.apply(fn, receiver, args);
          const sites = selectedCallSites(new Error().stack ?? "")
            .slice(0, 4)
            .join(" ");
          return sites && Effect.isEffect(read)
            ? Effect.provideService(read, contentHashCaller, sites)
            : read;
        },
      }),
    }));
  }
  for (const [source, names] of [
    [
      "workspace-state/workspace/materialized-tree",
      [
        "observeMaterializedTreeIntegrity",
        "computeMaterializedTreeIntegrityWalking",
        "computeMaterializedTreeIntegrityReading",
        "computeMaterializedTreeIntegrity",
        "computeMaterializedTreeDigests",
        "computeMaterializedTreeDigestsMatching",
      ],
    ],
    [
      "workspace-state/workspace/package-hash",
      ["computePackageContentHash", "observePackageContentHash"],
    ],
    ["acquisition/copy-directory", ["copyExtensionDirectory"]],
    ["sources/package-discovery", ["discoverExtensionPackages"]],
    [
      "resolution/axm-skill-candidate",
      [
        "evaluateAxmSkillCandidate",
        "validateAxmSkillCandidate",
        "validateAxmSkillCandidateReadingSkillMd",
      ],
    ],
  ] as const) {
    const address = new URL(
      "../packages/core/workspace-kernel/src/" + source + ".ts",
      import.meta.url,
    ).href;
    const original: Record<string, unknown> = await import(address);
    const exported = { ...original };
    for (const name of names) {
      const method = original[name];
      if (typeof method !== "function") throw new Error("Missing selected tree reader " + name);
      exported[name] = new Proxy(method, {
        apply(target, receiver, args) {
          const read: unknown = Reflect.apply(target, receiver, args);
          const input: unknown = args[0];
          const root =
            typeof input === "object" && input !== null && "packageRoot" in input
              ? input.packageRoot
              : input;
          if (typeof root !== "string" || !Effect.isEffect(read)) return read;
          return Effect.suspend(() => {
            let authority: string | undefined;
            try {
              const physical = nativeStat(root, { bigint: true, throwIfNoEntry: false });
              if (physical?.isDirectory()) {
                authority = privateId([physical.dev, physical.ino].join("/"));
                const absolute = path.resolve(root);
                if (materialName(absolute) === undefined) externalTrees.add(absolute);
              }
            } catch {
              /* The production reader owns its platform failures. */
            }
            return Effect.provideService(
              read,
              selectedTree,
              authority ? { directory: path.resolve(root), id: authority } : undefined,
            );
          });
        },
      });
    }
    mock.module(address, () => exported);
  }
}
if (process.env["AXM_WORKSPACE_DEMAND_CHALLENGE"] === "1") await installDemandProbe(mock.module);
process.on("exit", () => {
  for (const capture of localCaptures.values()) {
    for (const input of capture.inputs)
      input.span.copiedToScratch = capture.copied.has(input.relative);
  }
  const completed = new Map<string, string | undefined>();
  for (const [pending, span] of materialCaptures) {
    const digest = span.attributes.get("axm.candidate.material-inputs");
    const selected = typeof digest === "string" ? digest : undefined;
    completed.set(pending, selected);
    const masked = privateId(pending);
    if (masked !== undefined) completed.set(masked, privateId(selected));
  }
  const resources = process.resourceUsage();
  fs.writeFileSync(
    output,
    JSON.stringify(
      {
        directories,
        workspaceListings,
        visits,
        operands: Object.fromEntries(operands),
        demandComparisons: demandComparisons(),
        registryExtractions: extractedPackages.rows(),
        firstWork: firstWork.rows().map((row) => {
          if (directoryPublications.confirmed(row.context))
            row = {
              ...row,
              context: {
                ...row.context,
                emptyDirectoryPublication: true,
                directoryJournaledAt: directoryPublications.recordedAt(row.context),
              },
            };
          const verified = directoryPublications.verified(row.context);
          if (verified)
            row = { ...row, context: { ...row.context, verifiedDirectoryCreation: verified } };
          const { snapshot, entryKind } = row.context;
          const copy = snapshot === undefined ? undefined : savedSnapshots.get(snapshot);
          const capturedKind =
            snapshot && entryKind ? (preimageMaterials.get(snapshot) ?? copy?.kind) : undefined;
          if (capturedKind || copy)
            row = {
              ...row,
              context: {
                ...row.context,
                capturedKind,
                savedEntry: copy?.entry,
                savedFileAt: copy?.kind === "file" ? copy.completed : undefined,
              },
            };
          const claim = row.context.claimOperation;
          const entry = claim === undefined ? undefined : claimOperands.get(claim);
          return claim === undefined || entry === undefined
            ? row
            : {
                ...row,
                context: {
                  ...row.context,
                  claimSubject: privateId(entry),
                  claimAcquired: admittedClaims.has(claim),
                },
              };
        }),
        nativeClaims,
        mutations: mutations.map((change) =>
          change.directoryCreation
            ? { ...change, lockTransition: lockDirectories.grantFor(change.directoryCreation) }
            : change,
        ),
        workspaceReads,
        documentReads,
        instructionVisits,
        userCpuMicros: resources.userCPUTime,
        systemCpuMicros: resources.systemCPUTime,
        peakRssKiB: resources.maxRSS,
      },
      (key, value: unknown) =>
        (key === "candidate" || key === "candidateProof") &&
        typeof value === "string" &&
        completed.has(value)
          ? completed.get(value)
          : value,
    ),
  );
});
