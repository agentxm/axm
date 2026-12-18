import type { ProtectedStateSnapshot } from "@agentxm/test-support/protected-state";

export const ms = (n: number) => String(Math.round(n)) + "ms";

/** No changes means a single silent interval, even if control bytes arrived. */
export const timing = (times: readonly number[], exit: number, firstByte?: number) => {
  const first = times.at(0);
  const last = times.at(-1);
  let longest = 0;
  let start = 0;
  for (const [index, time] of times.entries()) {
    const next = times[index + 1];
    if (next !== undefined && next - time > longest) {
      start = time;
      longest = next - time;
    }
  }
  return [
    "first byte " + (firstByte === undefined ? "none" : ms(firstByte)),
    first === undefined ? "silent throughout " + ms(exit) : "initial silence " + ms(first),
    longest > 0 ? "longest gap " + ms(longest) + " from " + ms(start) : undefined,
    last === undefined
      ? undefined
      : last <= exit
        ? "trailing silence " + ms(exit - last)
        : "last output arrived after exit",
    "exit " + ms(exit),
  ]
    .filter(Boolean)
    .join(" · ");
};

export const workspaceChanges = (before: ProtectedStateSnapshot, after: ProtectedStateSnapshot) =>
  Object.entries(after).flatMap(([path, entries]) => {
    const prior = before[path] ?? {};
    const changes = Array.from(new Set([...Object.keys(prior), ...Object.keys(entries)])).filter(
      (key) => prior[key] !== entries[key],
    );
    // Summarize the internal package tree. Keep individual native destinations visible.
    if (path === "agent_extensions" && changes.length)
      return ["~ agent_extensions/ (" + String(changes.length) + " changed entries)"];
    return changes.map(
      (key) =>
        (prior[key] === undefined ? "+ " : entries[key] === undefined ? "- " : "~ ") +
        path +
        (key === "." ? "" : "/" + key),
    );
  });

export const transferSchedule = (name: string) =>
  name === "install-stall"
    ? [100, 250, 400, 600, 800, 1000, 5000, 5300, 5600, 6000]
    : name === "install-steady"
      ? Array.from({ length: 10 }, (_, i) => (i + 1) * 600)
      : [];

interface Request {
  readonly method: string;
  readonly path: string;
  readonly status: number;
}
export const retryObserved = (requests: readonly Request[]) =>
  requests.some(
    (r, i) =>
      r.path.endsWith("/skills/review") &&
      r.status === 503 &&
      requests
        .slice(i + 1)
        .some((next) => next.path === r.path && next.method === r.method && next.status === 200),
  );

/** A server write is evidence of a send, independent of what the client displayed. */
export const transferObserved = (
  schedule: readonly number[],
  writes: readonly number[],
  requests: readonly Request[],
) =>
  schedule.length > 0 &&
  writes.length === schedule.length &&
  writes.every((at, i) => Math.abs(at - (schedule[i] ?? 0)) < 250) &&
  requests.some(
    (r) =>
      r.method === "GET" &&
      r.path.includes("/skills/review/") &&
      r.path.endsWith("/archive") &&
      r.status === 200,
  );
