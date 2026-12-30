import { Platform } from "react-native";
import { OPENED, PAST, ROOMY } from "./modal-pages";

// 플러그인 목록과 예약처럼 작업 영역을 통째로 쓰는 화면을 창으로 띄운다.
// 불러오는 동안에는 화면을 알아볼 이름표가 없어, 누른 단추와 주소로 알아보고 표시를 단다.

interface El {
  readonly children: ArrayLike<El>;
  readonly parentElement: El | null;
  readonly style: { display: string };
  innerHTML: string;
  type?: string;
  append(node: El): void;
  remove(): void;
  closest(selector: string): El | null;
  matches(selector: string): boolean;
  querySelector(selector: string): El | null;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
interface Globals {
  document: {
    documentElement: El;
    createElement(tag: string): El;
    querySelector(selector: string): El | null;
    querySelectorAll(selector: string): ArrayLike<El>;
  };
  location: { readonly href: string; readonly pathname: string };
  history: { back(): void };
  matchMedia(query: string): { matches: boolean };
  requestAnimationFrame(callback: () => void): number;
  MutationObserver: new (listener: () => void) => {
    observe(node: El, options: { childList: true }): void;
    disconnect(): void;
  };
}

const web = Platform.OS === "web" ? (globalThis as unknown as Globals) : null;
/** 창으로 띄운 화면 */
export const WINDOW = "data-my-window";
/** 그 뒤에 비치는 작업 화면 */
export const BACKDROP = "data-my-backdrop";
export const CLOSE_BUTTON = "data-my-close";
/** 닫느라 지난 화면을 거슬러 가는 동안 */
const CLOSING = "data-my-closing";

const SLOT = '[data-testid="leading-region-slot"]';
/** 화면을 쌓아 두는 곳의 첫 화면 */
const SCREEN = `[data-testid="wide-shell"] div[style*="background-color"][style*="display:"]:not(${SLOT} *)`;
const SETTINGS = '[data-testid="settings-sidebar"]';
/** 창으로 띄우면 안 되는, 작업공간이 놓이는 화면 */
const HOST =
  '[data-testid^="workspace-deck-entry-"], [data-testid="workspace-shell"], [data-testid="new-workspace-header"], [data-testid="plugin-surface-body"]';
const OPENERS = '[data-testid="sidebar-plugins"], [data-testid="sidebar-schedules"]';
const KNOWN =
  '[data-testid="plugins-scroll"], [data-testid^="plugin-page"], [data-testid="plugin-listing"], [data-testid^="schedules-"]';
const ROUTE = /^\/(plugins|schedules)(\/|$)/;
/** 누른 뒤 화면이 바뀌기를 기다리는 시간 */
const WAIT_MS = 1500;
const BACK_MS = 400;
const MAX_BACK = 12;

const X = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`;

export const windowsBaseCss = `[${CLOSE_BUTTON}] { display: none; }`;

export function windowsCss(on: string): string {
  const header = `${on} [${WINDOW}] [data-testid="composer-dock-header"]`;
  const button = `${on} [${WINDOW}] > [${CLOSE_BUTTON}]`;
  return [
    `${header} { padding: 10px 44px 0 10px !important; background-color: transparent !important; }`,
    `${header} [data-testid="screen-header-row"] { border-bottom-color: transparent; }`,
    `${button} { all: unset; -webkit-app-region: no-drag; position: absolute; top: 14px; right: 16px; z-index: 1; width: 28px; height: 28px; border-radius: 14px;
      display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--colors-foreground); }`,
    `${button}:hover { background: var(--md-secondary-container); color: var(--md-on-secondary-container); }`,
    `${button}:focus-visible { outline: 2px solid var(--colors-accent); }`,
    `${on}[${CLOSING}] [${WINDOW}] { visibility: hidden; }`,
  ].join("\n");
}

export interface ModalWindows {
  /** 누르기 직전에 부른다. 직접 처리했으면 true */
  press(target: El): boolean;
  /** 창이 떠 있으면 닫고 true */
  close(): boolean;
  check(): void;
  dispose(): void;
}

export function createModalWindows(): ModalWindows {
  if (!web) return { press: () => false, close: () => false, check() {}, dispose() {} };
  const { document } = web;
  const root = document.documentElement;
  let stack: El | null = null;
  let expectUntil = 0;
  let watchUntil = 0;

  const screens = () => Array.from(stack?.children ?? []).filter((child) => child.style.display !== "");
  const shown = () => screens().reverse().find((screen) => screen.style.display !== "none") ?? null;

  const put = (node: El, name: string, wanted: boolean) => {
    if (node.hasAttribute(name) === wanted) return;
    if (wanted) node.setAttribute(name, "");
    else node.removeAttribute(name);
  };
  const addClose = (screen: El) => {
    if (screen.querySelector(`[${CLOSE_BUTTON}]`)) return;
    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute(CLOSE_BUTTON, "");
    button.setAttribute("aria-label", "닫기");
    button.innerHTML = X;
    screen.append(button);
  };

  function settle() {
    // 설정 창 안에서 연 플러그인 페이지는 modal-pages가 맡는다.
    if (root.hasAttribute(OPENED)) return;
    const first = document.querySelector(SCREEN)?.parentElement ?? null;
    if (first !== stack) {
      observer.disconnect();
      stack = first;
      if (stack) observer.observe(stack, { childList: true });
    }
    const all = screens();
    const top = shown();
    if (!top) return;
    const settings = top.querySelector(SETTINGS) !== null;
    const host = top.querySelector(HOST) !== null;
    if (settings || host) {
      expectUntil = 0;
      // 불러오는 동안 창으로 잘못 알아봤으면 되돌린다.
      put(top, WINDOW, false);
    } else if (Date.now() < expectUntil || ROUTE.test(web!.location.pathname) || top.querySelector(KNOWN)) {
      put(top, WINDOW, true);
      addClose(top);
    }
    // 창 위에 설정을 열어도 뒤에는 작업 화면이 비쳐야 한다.
    const open = top.hasAttribute(WINDOW) || (settings && all.some((screen) => screen.hasAttribute(WINDOW)));
    const behind = open
      ? all
          .slice(0, all.indexOf(top))
          .reverse()
          .find((screen) => !screen.hasAttribute(WINDOW) && !screen.hasAttribute(PAST) && !screen.querySelector(SETTINGS))
      : null;
    // 뒤에 비칠 작업 화면이 없으면(주소로 바로 연 때) 원래대로 둔다.
    if (open && !behind) put(top, WINDOW, false);
    for (const screen of all) put(screen, BACKDROP, screen === behind);
  }
  const observer = new web.MutationObserver(settle);
  const follow = () => {
    if (watchUntil === 0) return;
    settle();
    if (Date.now() < watchUntil) web.requestAnimationFrame(follow);
    else watchUntil = 0;
  };

  /** 창에서 목록과 상세를 오갔을 수 있어, 창이 아닌 화면이 나올 때까지 거슬러 간다. */
  const goBack = (left: number) => {
    const { href } = web.location;
    const until = Date.now() + BACK_MS;
    web.history.back();
    const wait = () => {
      settle();
      const top = shown();
      if (top && !top.hasAttribute(WINDOW)) return root.removeAttribute(CLOSING);
      const moved = web.location.href !== href;
      if (!moved && Date.now() < until) return void web.requestAnimationFrame(wait);
      // 주소가 바뀌어도 화면은 조금 뒤에 따라온다.
      setTimeout(() => {
        settle();
        if (moved && left > 1 && shown()?.hasAttribute(WINDOW)) goBack(left - 1);
        else root.removeAttribute(CLOSING);
      }, 60);
    };
    web.requestAnimationFrame(wait);
  };
  const close = () => {
    if (!web.matchMedia(ROOMY).matches || root.hasAttribute(OPENED) || !shown()?.hasAttribute(WINDOW)) return false;
    if (!root.hasAttribute(CLOSING)) {
      root.setAttribute(CLOSING, "");
      expectUntil = 0;
      goBack(MAX_BACK);
    }
    return true;
  };

  return {
    press(target) {
      if (target.closest(`[${CLOSE_BUTTON}]`)) return close();
      if (target.closest(OPENERS)) expectUntil = Date.now() + WAIT_MS;
      const idle = watchUntil === 0;
      watchUntil = Date.now() + WAIT_MS;
      if (idle) web.requestAnimationFrame(follow);
      return false;
    },
    close,
    check: settle,
    dispose() {
      observer.disconnect();
      stack = null;
      watchUntil = 0;
      root.removeAttribute(CLOSING);
      for (const name of [WINDOW, BACKDROP]) {
        for (const node of Array.from(document.querySelectorAll(`[${name}]`))) node.removeAttribute(name);
      }
      for (const button of Array.from(document.querySelectorAll(`[${CLOSE_BUTTON}]`))) button.remove();
    },
  };
}
