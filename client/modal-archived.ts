import { Platform } from "react-native";
import { ENTER, LEVEL3, SCRIM, SHAPE } from "./material-css";

// 보관한 워크스페이스를 열면 Paseo는 작업 화면 자리에 "보관 취소" 단추 하나를 크게 띄운다.
// 이 화면은 설정과 달리 작업공간을 쌓아 두는 곳(deck)에 한 칸으로 들어가고 뒤로 가기에도 남지 않는다.
// 직전에 보던 작업공간을 뒤에 비추고 작은 창으로 띄우며, 닫으면 그 작업공간을 다시 연다.

interface El {
  readonly offsetWidth: number;
  readonly isConnected: boolean;
  closest(selector: string): El | null;
  querySelector(selector: string): El | null;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  click(): void;
}
interface Globals {
  document: { querySelector(selector: string): El | null; querySelectorAll(selector: string): ArrayLike<El> };
}

const web = Platform.OS === "web" ? (globalThis as unknown as Globals) : null;
/** 창으로 띄운 보관 화면 */
export const ARCHIVED = "data-my-archived";
/** 그 뒤에 비치는 작업공간 */
export const ARCHIVED_BASE = "data-my-archived-base";

const ENTRY = "workspace-deck-entry-";
const DECK = `[data-testid^="${ENTRY}"]`;
const NAME = '[data-testid="workspace-archived-name"]';
const WORKSPACE = '[data-testid="workspace-shell"]';
/** 명령 창의 보관된 줄에 있는 "보관 취소" 단추. 이름 끝에 그 작업공간의 번호가 있다. */
const RESTORE = "command-center-unarchive-";
const HEADER = '[data-testid="composer-dock-header"]';
/** 누른 뒤 화면이 바뀌기를 기다리는 시간 */
const WAIT_MS = 3000;

type OpenWorkspace = (input: { workspaceId: string; serverId?: string }) => void;
let openWorkspace: OpenWorkspace | undefined;
/** 작업공간을 여는 함수는 화면에 놓인 플러그인 컴포넌트만 받는다. */
export function keepNavigation(open: OpenWorkspace | undefined): void {
  openWorkspace = open;
}

/** 내용이 적어, 설정이 화면을 다 쓰는 좁은 창에서도 창으로 띄운다. */
export function archivedCss(on: string): string {
  const screen = `${on} [${ARCHIVED}]`;
  const behind = `${on} [${ARCHIVED_BASE}]`;
  return [
    `${behind} { display: flex !important; }`,
    `${screen} { position: fixed !important; inset: 0 !important; margin: auto; z-index: 20; box-sizing: border-box; overflow: hidden;
      width: min(440px, calc(100vw - 48px)); height: min(360px, calc(100vh - 48px)); border-radius: ${SHAPE.extraLarge}px; box-shadow: ${LEVEL3};
      background-color: var(--colors-surface0); -webkit-app-region: no-drag !important; }`,
    // 보이지 않던 작업공간은 누르기를 받지 않아, 그대로 두면 바깥을 눌러도 뒤의 단추가 눌린다.
    `${behind}::after { content: ""; position: fixed; inset: 0; z-index: 5; background: ${SCRIM}; pointer-events: auto; }`,
    `@media (prefers-reduced-motion: no-preference) {
      ${screen} { animation: material-you-modal 300ms ${ENTER}; }
      ${behind}::after { animation: material-you-fade 180ms ease-out; } }`,
    `${screen} ${HEADER} { display: none !important; }`,
    `${screen} ${HEADER} + div { margin: 0 !important; border-radius: 0 !important; clip-path: none !important; }`,
  ].join("\n");
}

export interface ModalArchived {
  /** 누르기 직전에 부른다. */
  press(target: El): void;
  /** 창이 떠 있으면 닫고 true */
  close(): boolean;
  check(): void;
  dispose(): void;
}

export function createModalArchived(): ModalArchived {
  if (!web) return { press() {}, close: () => false, check() {}, dispose() {} };
  const { document } = web;
  const idOf = (entry: El) => entry.getAttribute("data-testid")?.slice(ENTRY.length) ?? "";
  /** 누르기 직전에 보던 작업공간 */
  let from: El | null = null;
  /** 명령 창에 보이던 보관된 작업공간. 불러오는 동안에도 전체 화면이 비치지 않게 미리 알아 둔다. */
  let expected = new Set<string>();
  let expectUntil = 0;
  /** 바로 보관을 취소하는 단추를 눌렀다. 작업공간이 열리므로 창이 필요 없다. */
  let restoring = false;
  let shown: El | null = null;
  let base: El | null = null;

  const clear = () => {
    shown?.removeAttribute(ARCHIVED);
    base?.removeAttribute(ARCHIVED_BASE);
    shown = base = null;
  };
  const find = () => {
    const archived = document.querySelector(`${DECK} ${NAME}`)?.closest(DECK);
    if (archived) return archived;
    // 보관을 취소하면 이름이 먼저 사라진다. 작업 화면이 들어올 때까지는 창으로 둔다.
    if (shown?.isConnected && !shown.querySelector(WORKSPACE)) return shown;
    if (Date.now() > expectUntil) return null;
    const loading = Array.from(document.querySelectorAll(DECK)).find((entry) => expected.has(idOf(entry)));
    return loading && !loading.querySelector(WORKSPACE) ? loading : null;
  };
  /** Enter로 고르면 Paseo가 명령 창을 먼저 닫으므로, 누르는 순간이 아니라 떠 있는 동안 읽어 둔다. */
  const readRows = () => {
    const rows = Array.from(document.querySelectorAll(`[data-testid^="${RESTORE}"]`));
    if (rows.length === 0) {
      if (expectUntil === Infinity) expectUntil = Date.now() + WAIT_MS;
      restoring = false;
    } else if (!restoring) {
      expected = new Set(rows.map((row) => row.getAttribute("data-testid")?.slice(RESTORE.length) ?? ""));
      expectUntil = Infinity;
    }
  };
  const check = () => {
    readRows();
    const next = find();
    // 뒤에 비칠 작업공간이 없으면(주소로 바로 연 때) 원래대로 둔다.
    const behind = next && next === shown ? base : from;
    if (!next || !behind?.isConnected || behind === next) return clear();
    if (next === shown) return;
    clear();
    shown = next;
    base = behind;
    shown.setAttribute(ARCHIVED, "");
    base.setAttribute(ARCHIVED_BASE, "");
  };

  return {
    press(target) {
      if (shown) return;
      from = Array.from(document.querySelectorAll(DECK)).find((entry) => entry.offsetWidth > 0 && entry.querySelector(WORKSPACE)) ?? null;
      if (target.closest(`[data-testid^="${RESTORE}"]`)) {
        restoring = true;
        expected.clear();
      }
    },
    close() {
      if (!shown || !base) return false;
      const id = idOf(base);
      const at = id.indexOf(":");
      if (openWorkspace && at > 0) openWorkspace({ serverId: id.slice(0, at), workspaceId: id.slice(at + 1) });
      else document.querySelector(`[data-testid="sidebar-workspace-row-${id}"]`)?.click();
      return true;
    },
    check,
    dispose() {
      clear();
      from = null;
      expected.clear();
    },
  };
}
