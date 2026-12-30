import { Platform } from "react-native";
import { ENTER, SHAPE } from "./material-css";

// 설정 창 안에서 화면이 바뀔 때의 일을 맡는다.
// Paseo는 메뉴를 누를 때마다 설정 화면을 새로 만들고, 플러그인 메뉴는 아예 다른 페이지(/plugins)로 보낸다.
// 창은 그대로 있는 것처럼 보이게 하고, 플러그인 페이지에는 설정 메뉴의 사본을 붙여 같은 창에 담는다.

interface El {
  readonly children: ArrayLike<El>;
  readonly parentElement: El | null;
  readonly style: { display: string };
  className: string;
  textContent: string | null;
  readonly sheet?: { cssRules: ArrayLike<{ cssText: string }> } | null;
  scrollTop: number;
  cloneNode(deep: true): El;
  append(node: El): void;
  remove(): void;
  click(): void;
  contains(node: El | null): boolean;
  closest(selector: string): El | null;
  matches(selector: string): boolean;
  querySelector(selector: string): El | null;
  querySelectorAll(selector: string): ArrayLike<El>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  animate(frames: Record<string, string>[], timing: { duration: number; easing: string }): void;
}
interface Globals {
  document: {
    documentElement: El;
    createElement(tag: string): El;
    querySelector(selector: string): El | null;
    querySelectorAll(selector: string): ArrayLike<El>;
  };
  location: { pathname: string };
  getComputedStyle(node: El): { backgroundColor: string };
  matchMedia(query: string): { matches: boolean };
  requestAnimationFrame(callback: () => void): number;
  MutationObserver: new (listener: () => void) => {
    observe(node: El, options: { childList: true; subtree?: boolean }): void;
    disconnect(): void;
  };
}

const web = Platform.OS === "web" ? (globalThis as unknown as Globals) : null;
/** 이보다 작은 창에서는 설정이 원래대로 화면을 다 쓴다. */
export const ROOMY = "(min-width: 900px) and (min-height: 560px)";
/** 설정 메뉴에서 연 플러그인 페이지 */
export const PAGE = "data-my-page";
/** 창을 처음 열 때 보이던 화면 */
export const BEHIND_PAGE = "data-my-behind";
/** 창이 이미 열려 있었다는 표시. 이때 새로 만든 화면에는 창이 떠오르는 움직임을 주지 않는다. */
export const OPENED = "data-my-modal-open";
/** 메뉴 사본에서 `data-testid`를 대신한다. 원래 이름을 두면 Paseo의 설정으로 잘못 알아본다. */
const NAV = "data-my-nav";
const PICKED = "data-my-picked";
/** 설정으로 돌아온 뒤에도 Paseo가 숨긴 채 쌓아 두는 플러그인 페이지. 창 뒤에 비치지 않게 한다. */
export const PAST = "data-my-past";
const SIDEBAR = "settings-sidebar";
const SCROLL = "settings-sidebar-scroll-body";
const BACK = "settings-back-to-workspace";
const PLUGINS = "settings-host-section-plugins";
const NAV_WIDTH = 240;
const SWITCH_MS = 300;
/** 눌러서 옮겨 갈 화면이 그려지기를 기다리는 시간 */
const WAIT_MS = 1500;
const SHIFT = 24;

const id = (name: string) => `[data-testid="${name}"]`;
/** 진짜 메뉴와 사본 어느 쪽이든 */
const either = (name: string) => `:is(${id(name)}, [${NAV}="${name}"])`;
const SECTION = ["settings-section-", "settings-host-section-"]
  .flatMap((name) => [`[data-testid^="${name}"]`, `[${NAV}^="${name}"]`])
  .join(", ");

export function pagesCss(on: string): string {
  const page = `${on} [${PAGE}]`;
  const nav = `${page} > [${NAV}="${SIDEBAR}"]`;
  return [
    `${page} { padding-left: ${NAV_WIDTH}px !important; background-color: var(--md-settings) !important; }`,
    `${nav} { display: flex !important; position: absolute; left: 0; top: 0; bottom: 0; width: ${NAV_WIDTH}px; border-right: 1px solid transparent !important; }`,
    `${on} [${PAST}] { display: none !important; }`,
    // 고른 메뉴의 바탕은 가운데에서 양옆으로 펼쳐진다.
    `${on} [${PICKED}] { position: relative; isolation: isolate; background-color: transparent !important; }`,
    `${on} [${PICKED}]::before { content: ""; position: absolute; inset: 0; z-index: -1; border-radius: ${SHAPE.large}px; background: var(--md-secondary-container); }`,
    `@media (prefers-reduced-motion: no-preference) { ${on} [${PICKED}]::before { animation: material-you-pick ${SWITCH_MS}ms ${ENTER}; } }`,
  ].join("\n");
}
/** 창이 작아지면 사본을 감춘다. */
export const pagesBaseCss = `[${NAV}="${SIDEBAR}"] { display: none !important; }
  @keyframes material-you-pick { from { opacity: 0; transform: scaleX(0.4); } }`;

export interface ModalPages {
  /** 누르기 직전에 부른다. 직접 처리했으면 true */
  press(target: El, behind: El | null): boolean;
  /** 플러그인 페이지가 창에 담겨 있으면 닫고 true */
  close(): boolean;
  check(): void;
  dispose(): void;
}

export function createModalPages(): ModalPages {
  if (!web) return { press: () => false, close: () => false, check() {}, dispose() {} };
  const { document } = web;
  const root = document.documentElement;
  let stack: El | null = null;
  let behind: El | null = null;
  let shown: El | null = null;
  /** 플러그인 페이지에 붙일 메뉴 사본. 설정 메뉴에서 연 때만 있다. */
  let nav: El | null = null;
  let scroll = 0;
  let from = -1;
  let picked: string | null = null;
  let pending: { name: string; until: number } | null = null;
  /** 플러그인 페이지가 떠 있는데 주소는 다른 곳이기 시작한 때 */
  let awaySince = 0;

  const nameOf = (node: El | null) => node?.getAttribute("data-testid") ?? node?.getAttribute(NAV) ?? null;
  const sections = (area: El) => Array.from(area.querySelectorAll(SECTION));
  /** 고른 메뉴인지. 바탕이 펼쳐지는 동안에는 원래 바탕을 비워 두므로 표시로 알아본다. */
  const filled = (node: El) =>
    node.getAttribute(PICKED) !== null || !/^rgba\(.*, 0\)$|^transparent$/.test(web.getComputedStyle(node).backgroundColor);

  /** 사본에서 고른 표시를 플러그인으로 옮긴다. */
  function copyNav(sidebar: El): El {
    const originals = sections(sidebar);
    const target = originals.findIndex((item) => nameOf(item) === PLUGINS);
    const selected = originals.findIndex((item, index) => index !== target && filled(item));
    const plain = originals.findIndex((item, index) => index !== target && index !== selected);
    const copy = sidebar.cloneNode(true);
    const items = sections(copy);
    const dress = (item: El | undefined, model: El | undefined) => {
      if (!item || !model) return;
      item.className = model.className;
      const color = model.querySelector("svg")?.getAttribute("stroke");
      for (const part of Array.from(item.querySelectorAll("[stroke]"))) if (color) part.setAttribute("stroke", color);
      const labels = Array.from(model.children).filter((child) => !child.matches("svg"));
      Array.from(item.children)
        .filter((child) => !child.matches("svg"))
        .forEach((label, index) => (label.className = labels[index]?.className ?? label.className));
    };
    dress(items[target], originals[selected]);
    dress(items[selected], originals[plain]);
    for (const node of [copy, ...Array.from(copy.querySelectorAll("[data-testid]"))]) {
      node.setAttribute(NAV, node.getAttribute("data-testid") ?? "");
      node.removeAttribute("data-testid");
      node.removeAttribute(PICKED);
    }
    copy.append(keepStyles());
    return copy;
  }

  /** Paseo는 설정 화면을 치울 때 그 화면만 쓰던 규칙도 지운다. 사본이 제 모양을 지키도록 규칙을 함께 담아 둔다. */
  function keepStyles(): El {
    const rules = Array.from(document.querySelector("#unistyles-web")?.sheet?.cssRules ?? [])
      .map((rule) => rule.cssText)
      .filter((text) => text.includes(".unistyles_"));
    const style = document.createElement("style");
    style.textContent = `@scope ([${NAV}="${SIDEBAR}"]) {\n${rules.join("\n")}\n}`;
    return style;
  }

  const leavePlugins = () => {
    nav?.remove();
    nav = null;
    awaySince = 0;
    for (const node of Array.from(document.querySelectorAll(`[${PAGE}]`))) {
      node.removeAttribute(PAGE);
      node.setAttribute(PAST, "");
    }
  };
  const forget = () => {
    observer.disconnect();
    leavePlugins();
    for (const name of [PAST, BEHIND_PAGE]) {
      for (const node of Array.from(document.querySelectorAll(`[${name}]`))) node.removeAttribute(name);
    }
    stack = behind = shown = null;
    pending = null;
    picked = null;
    root.removeAttribute(OPENED);
  };

  /** 지금 보이는 창 속 화면. 바뀌는 동안에는 둘이 겹쳐 있고, 나중 것이 위에 있다. */
  const current = () =>
    Array.from(stack?.children ?? []).reverse().find((child) => child !== behind && child.style.display !== "none") ?? null;

  /** 목록이 다 그려지기 전에는 끝까지 내려가지 않으므로 잠시 되풀이한다. */
  function restoreScroll(list: El, goal: number, until: number) {
    list.scrollTop = goal;
    if (list.scrollTop < goal - 1 && Date.now() < until) web!.requestAnimationFrame(() => restoreScroll(list, goal, until));
  }

  function arrive(screen: El) {
    const list = screen.querySelector(either(SCROLL));
    if (list) restoreScroll(list, scroll, Date.now() + 500);
    const items = sections(screen);
    const index = items.findIndex((item) => nameOf(item) === picked);
    const chosen = picked ? items[index] : null;
    if (chosen) {
      chosen.setAttribute(PICKED, "");
      setTimeout(() => chosen.removeAttribute(PICKED), SWITCH_MS + 100);
    }
    if (web!.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // 메뉴를 옮기면 고른 쪽에서 올라오거나 내려오고, 플러그인 안으로 들어가거나 나오면 옆에서 온다.
    const forward = chosen ? index >= from : screen.querySelector(id("plugin-page")) !== null;
    const offset = `${forward ? SHIFT : -SHIFT}px`;
    const body = screen.querySelector(id("settings-detail-scroll-body")) ?? screen;
    for (const part of Array.from(body.children)) {
      if (part === nav) continue;
      part.animate(
        [
          { opacity: "0", transform: chosen ? `translateY(${offset})` : `translateX(${offset})` },
          { opacity: "1", transform: "none" },
        ],
        { duration: SWITCH_MS, easing: ENTER },
      );
    }
  }

  /** 화면이 바뀌면 그려지기 전에 불린다. */
  const settle = () => {
    if (!stack) return;
    if (pending) {
      const item = document.querySelector(id(pending.name));
      if (item) {
        const { name } = pending;
        pending = null;
        picked = name;
        item.click();
        // 이미 그 메뉴가 열려 있으면 화면이 더 바뀌지 않으므로 직접 마무리한다.
        if (name !== BACK) setTimeout(settle, 50);
        return;
      }
      if (Date.now() > pending.until) pending = null;
    }
    const screen = current();
    // 옛 화면이 빠지고 새 화면이 들어오기 전에는 잠깐 비어 있다. 작업 화면이 돌아왔을 때만 닫힌 것이다.
    if (!screen) {
      if (behind?.style.display !== "none") forget();
      return;
    }
    const settings = screen.querySelector(id(SIDEBAR)) !== null;
    if (settings && screen !== shown) leavePlugins();
    else if (!settings && !nav) return forget();
    else if (!settings && nav && nav.parentElement !== screen) {
      screen.setAttribute(PAGE, "");
      screen.removeAttribute(PAST);
      screen.append(nav);
    }
    if (screen === shown) return;
    shown = screen;
    arrive(screen);
    picked = null;
  };
  const observer = new web.MutationObserver(settle);

  /** 플러그인 페이지에서는 진짜 설정으로 돌아간 다음 그 메뉴를 누른다. */
  const go = (name: string) => {
    pending = { name, until: Date.now() + WAIT_MS };
    document.querySelector(id("sidebar-settings"))?.click();
    const wait = () => {
      if (!pending) return;
      settle();
      if (pending) web.requestAnimationFrame(wait);
    };
    web.requestAnimationFrame(wait);
  };

  return {
    press(target, behindNow) {
      if (behindNow && !stack && web.matchMedia(ROOMY).matches) {
        behind = behindNow;
        behind.setAttribute(BEHIND_PAGE, "");
        stack = behindNow.parentElement;
        if (stack) observer.observe(stack, { childList: true });
        shown = current();
        root.setAttribute(OPENED, "");
      }
      if (!stack || !shown) return false;
      const sidebar = shown.querySelector(either(SIDEBAR));
      const list = shown.querySelector(either(SCROLL));
      if (list) scroll = list.scrollTop;
      const item = target.closest(`${SECTION}, ${either(BACK)}, [${NAV}][role="button"]`);
      const name = nameOf(item);
      if (sidebar && name) {
        const items = sections(sidebar);
        from = items.findIndex((candidate) => (nav ? nameOf(candidate) === PLUGINS : filled(candidate) && candidate !== item));
        picked = name;
      }
      if (nav && item && name && nav.contains(item)) {
        if (name !== PLUGINS) go(name);
        else if (shown.querySelector(id("plugin-page"))) {
          // 플러그인 상세에서 메뉴를 다시 누르면 목록으로 돌아간다.
          picked = null;
          document.querySelector(id("sidebar-plugins"))?.click();
        }
        return true;
      }
      if (!nav && name === PLUGINS && sidebar) nav = copyNav(sidebar);
      return false;
    },
    close() {
      if (!nav?.parentElement) return false;
      go(BACK);
      return true;
    },
    check() {
      if (!stack) return;
      // 플러그인이 아닌 곳으로 갔으면 창에 담지 않는다. 주소와 화면은 동시에 바뀌지 않으므로, 어긋난 채로 머물 때만 그렇게 본다.
      const away = nav?.parentElement && !pending && !web.location.pathname.startsWith("/plugins");
      if (!away) awaySince = 0;
      else awaySince ||= Date.now();
      if (awaySince && Date.now() - awaySince > WAIT_MS) forget();
      else settle();
    },
    dispose: forget,
  };
}
