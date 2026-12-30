import type { PluginClientContext } from "@getpaseo/plugin/client";

// 접어 둔 프로젝트는 줄이 화면에 없어 상태를 읽을 수 없다. 막대가 쓸 수 있게 워크스페이스의 상태를 따로 받아 둔다.

export type Status = "needs_input" | "failed" | "running" | "waiting" | "attention" | "done";

interface Entry {
  readonly id: string;
  /** 프로젝트의 이름. 프로젝트 없이 만든 것은 null */
  readonly project: string | null;
  readonly name: string;
  readonly status: Status;
}
let entries: Entry[] = [];
const listeners = new Set<() => void>();

/** 받아 둔 상태가 바뀔 때마다 부른다. */
export function onWorkspaceStates(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const REFRESH_MS = 300;

export function startWorkspaceStates(client: PluginClientContext): () => void {
  let stopped = false;
  let release = () => {};
  let waiting: ReturnType<typeof setTimeout> | undefined;

  const keep = (list: Awaited<ReturnType<typeof client.paseo.workspaces.list>>["entries"]) => {
    entries = list
      .filter((item) => !item.background && !item.archivingAt)
      .map((item) => ({
        id: item.id,
        project: item.projectId ? (item.projectDisplayName ?? null) : null,
        name: item.title ?? item.name,
        status: item.status,
      }));
    for (const listener of listeners) listener();
  };
  const load = async () => {
    const page = await client.paseo.workspaces.list({ page: { limit: 200 } });
    if (!stopped) keep(page.entries);
  };
  // 연결이 끊긴 동안에는 읽지 못한다. 다음 소식이 오면 다시 읽는다.
  const refresh = () => {
    clearTimeout(waiting);
    waiting = setTimeout(() => void load().catch(() => {}), REFRESH_MS);
  };
  const stopUpdates = client.paseo.workspaces.subscribe(refresh);
  client.paseo.workspaces
    .list({ page: { limit: 200 }, subscribe: {} })
    .then((page) => {
      if (stopped) return void page.subscription.release();
      release = () => void page.subscription.release();
      keep(page.entries);
    })
    .catch(() => {});

  return () => {
    stopped = true;
    clearTimeout(waiting);
    stopUpdates();
    release();
    entries = [];
  };
}

/** 이 이름의 프로젝트에 든 워크스페이스들의 상태. 모르는 이름이면 빈 배열 */
export const statusesOf = (project: string): Status[] =>
  entries.filter((entry) => entry.project === project).map(({ status }) => status);

/** 프로젝트 없이 만든 것들의 상태를 이름으로 찾는다. */
export const looseStatuses = (names: string[]): Status[] =>
  entries.filter((entry) => entry.project === null && names.includes(entry.name)).map(({ status }) => status);

export const statusOf = (workspace: string): Status | null =>
  entries.find(({ id }) => id === workspace)?.status ?? null;

export const projectOf = (workspace: string): string | null =>
  entries.find(({ id }) => id === workspace)?.project ?? null;
