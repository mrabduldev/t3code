import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { resolveProjectFolderDot } from "@t3tools/client-runtime/state/thread-list";
import {
  resolveThreadListStatus,
  type ThreadListRowStatusInput,
  type ThreadListStatusInput,
} from "@t3tools/client-runtime/state/thread-status";

export const THREAD_EXECUTION_STATES = [
  "running",
  "waiting",
  "blocked",
  "failed",
  "completed",
  "idle",
] as const;

export type ThreadExecutionState = (typeof THREAD_EXECUTION_STATES)[number];

type ThreadExecutionInput = ThreadListStatusInput & Pick<EnvironmentThreadShell, "latestRun">;

/**
 * One of six execution states for filters and counts. The row's own status pill
 * stays more specific; this folds it so every thread lands in exactly one state.
 */
function resolveThreadExecutionState(thread: ThreadExecutionInput): ThreadExecutionState {
  const status = resolveThreadListStatus(thread);
  switch (status) {
    case "approval":
    case "input":
    case "action":
    case "request":
      return "waiting";
    case "connecting":
    case "reconnecting":
    case "preparing":
    case "working":
      return "running";
    case "offline":
    case "limited":
      return "blocked";
    case "failed":
      return "failed";
    case "waiting":
      if (thread.blockedOnThreadWait === true) return "blocked";
      break;
    case "ready":
      break;
  }
  if (thread.latestRun?.status === "failed") return "failed";
  return thread.latestRun?.status === "completed" ? "completed" : "idle";
}

export type ProjectRailDot = NonNullable<ReturnType<typeof resolveProjectFolderDot>>;

export interface ProjectRailActivity {
  readonly dot: ProjectRailDot | null;
  readonly running: number;
}

const NO_ACTIVITY: ProjectRailActivity = { dot: null, running: 0 };

type RailThread = ThreadListRowStatusInput &
  ThreadExecutionInput &
  Pick<EnvironmentThreadShell, "id" | "environmentId" | "projectId" | "settledAt" | "archivedAt">;

/** What each project's open threads are doing, keyed by project key. */
export function summarizeProjectRailActivity<
  TGroup extends {
    readonly projectKey: string;
    readonly memberProjectRefs: ReadonlyArray<{
      readonly environmentId: string;
      readonly projectId: string;
    }>;
  },
>(
  groups: readonly TGroup[],
  threads: readonly RailThread[],
  lastVisitedAtOf: (thread: RailThread) => string | null | undefined,
): Map<string, ProjectRailActivity> {
  const projectKeyByMember = new Map<string, string>();
  for (const group of groups) {
    for (const ref of group.memberProjectRefs) {
      projectKeyByMember.set(`${ref.environmentId}:${ref.projectId}`, group.projectKey);
    }
  }
  const threadsByProjectKey = new Map<string, RailThread[]>();
  for (const thread of threads) {
    if (thread.settledAt !== null || thread.archivedAt !== null) continue;
    const projectKey = projectKeyByMember.get(`${thread.environmentId}:${thread.projectId}`);
    if (projectKey === undefined) continue;
    // The local visit can be newer than the server's, and decides whether a finished run is unseen.
    const visited = { ...thread, lastVisitedAt: lastVisitedAtOf(thread) };
    const members = threadsByProjectKey.get(projectKey);
    if (members) members.push(visited);
    else threadsByProjectKey.set(projectKey, [visited]);
  }
  const activity = new Map<string, ProjectRailActivity>();
  for (const [projectKey, members] of threadsByProjectKey) {
    activity.set(projectKey, {
      dot: resolveProjectFolderDot(members),
      running: members.filter((thread) => resolveThreadExecutionState(thread) === "running").length,
    });
  }
  return activity;
}

export function projectRailActivityOf(
  activity: ReadonlyMap<string, ProjectRailActivity>,
  projectKey: string,
): ProjectRailActivity {
  return activity.get(projectKey) ?? NO_ACTIVITY;
}

export interface SidebarThreadFilter {
  readonly state: ThreadExecutionState | null;
  readonly agent: string | null;
}

export const NO_THREAD_FILTER: SidebarThreadFilter = { state: null, agent: null };

export function isThreadFilterActive(filter: SidebarThreadFilter): boolean {
  return filter.state !== null || filter.agent !== null;
}

/** Keeps the threads the filter matches. `keep` exempts a thread, such as the open one. */
export function filterSidebarThreads<T extends ThreadExecutionInput>(
  threads: readonly T[],
  filter: SidebarThreadFilter,
  agentOf: (thread: T) => string | null,
  keep: (thread: T) => boolean,
): readonly T[] {
  if (!isThreadFilterActive(filter)) return threads;
  return threads.filter(
    (thread) =>
      keep(thread) ||
      ((filter.state === null || resolveThreadExecutionState(thread) === filter.state) &&
        (filter.agent === null || agentOf(thread) === filter.agent)),
  );
}
