import { Platform } from "react-native";

// 탭을 누를 때마다 `openScreen`을 부르는 플러그인은 화면을 [작업 화면, 탭, 탭, …]으로 쌓는다.
// 창 하나 안에서 바뀌는 것처럼 보이도록 뒤에는 늘 작업 화면을 두고, 닫을 때는 쌓인 것을 한 번에 거슬러 간다.

interface El {
  readonly children: ArrayLike<El>;
  readonly parentElement: El | null;
  readonly style: { display: string };
  closest(selector: string): El | null;
  querySelector(selector: string): El | null;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
interface Globals {
  document: {
    querySelector(selector: string): El | null;
    querySelectorAll(selector: string): ArrayLike<El>;
  };
  history: { go(delta: number): void };
  MutationObserver: new (listener: () => void) => {
    observe(node: El, options: { childList: true }): void;
    disconnect(): void;
  };
}

const web = Platform.OS === "web" ? (globalThis as unknown as Globals) : null;
/** 플러그인 창 뒤에 비치는 작업 화면 */
export const BASE = "data-my-base";
/** 다른 플러그인 화면과 함께 쌓인 플러그인 화면. 창은 이미 떠 있으므로 떠오르는 움직임을 주지 않는다. */
export const STACKED = "data-my-stacked";

export const SURFACE = '[data-testid="plugin-surface-body"]';
const DECK = '[data-testid^="workspace-deck-entry-"]';
const SHELL = '[data-testid="wide-shell"]';
const SCREEN = 'div[style*="background-color"][style*="display:"]';
/** 돌아간 화면이 자리 잡기를 기다리는 시간 */
const BACK_MS = 400;
const MAX_TRIES = 3;

export interface ModalSurfaces {
  /** 플러그인 화면이 쌓여 있으면 모두 닫고 true */
  close(): boolean;
  check(): void;
  dispose(): void;
}

export function createModalSurfaces(): ModalSurfaces {
  if (!web) return { close: () => false, check() {}, dispose() {} };
  const { document } = web;
  let stack: El | null = null;
  let closing: ReturnType<typeof setTimeout> | undefined;

  const put = (node: El, name: string, wanted: boolean) => {
    if (node.hasAttribute(name) === wanted) return;
    if (wanted) node.setAttribute(name, "");
    else node.removeAttribute(name);
  };
  const isSurface = (screen: El) => screen.querySelector(SURFACE) !== null;

  /** 맨 위가 플러그인 화면이면 그 아래의 작업 화면과 사이의 간격을 알려 준다. */
  function read() {
    const screens = Array.from(stack?.children ?? []);
    const top = screens.findLastIndex((screen) => screen.style.display !== "none");
    if (top < 0 || !isSurface(screens[top]!)) return { screens, base: -1, depth: 0 };
    const base = screens.findLastIndex((screen, index) => index < top && !isSurface(screen));
    return { screens, base, depth: base < 0 ? 0 : top - base };
  }

  function settle() {
    const next = document.querySelector(`${SHELL} :is(${SURFACE}, ${DECK})`)?.closest(SCREEN)?.parentElement ?? null;
    if (next !== stack) {
      observer.disconnect();
      stack = next;
      if (stack) observer.observe(stack, { childList: true });
    }
    const { screens, base, depth } = read();
    screens.forEach((screen, index) => {
      put(screen, BASE, index === base);
      // 앞 화면으로 돌아왔을 때도 다시 떠오르지 않게, 한 번 단 표시는 화면이 없어질 때까지 둔다.
      if (depth > 1 && index > base) put(screen, STACKED, true);
    });
  }
  const observer = new web.MutationObserver(settle);

  function leave(tries: number) {
    settle();
    const { depth } = read();
    closing = undefined;
    if (depth === 0 || tries === 0) return;
    web!.history.go(-depth);
    closing = setTimeout(() => leave(tries - 1), BACK_MS);
  }

  return {
    close() {
      if (closing !== undefined) return true;
      settle();
      if (read().depth < 2) return false;
      leave(MAX_TRIES);
      return true;
    },
    check: settle,
    dispose() {
      clearTimeout(closing);
      closing = undefined;
      observer.disconnect();
      stack = null;
      for (const name of [BASE, STACKED]) {
        for (const node of Array.from(document.querySelectorAll(`[${name}]`))) node.removeAttribute(name);
      }
    },
  };
}
