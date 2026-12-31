import { labelNow } from "./messages";
import { Platform } from "react-native";
import { leaveSidebar } from "./rail-ghost";
import { createRailTips, TIP_NAME } from "./rail-tips";
import { clearTree, headOf, INITIAL, initials, markTree, openSection, type Section, TREE, type TreeElement } from "./rail-tree";
import { clearStates, markStates } from "./rail-state";
import { onWorkspaceStates } from "./workspace-states";
import {
  FLYOUT_ATTRIBUTE,
  FOOTER_PLUGIN,
  MORE,
  NEW_ROW,
  PLUGIN,
  PROJECT,
  RAIL_ATTRIBUTE,
  TOOL,
  TOOLS,
  VIEW,
  WORKSPACE,
} from "./rail-css";

// Paseo는 사이드바를 접으면 목록을 화면에서 없앤다. 아이콘을 남기려면 열어 둔 채 폭만 줄여야 하므로,
// 사용자가 접는 순간 다시 열고 "아이콘 막대" 표시를 뒤집는다. 단축키와 명령이 이 길을 지난다.
// 접기 단추는 닫았다 여는 동안 화면을 두 번 그리지 않도록, Paseo에 닿기 전에 가로채 표시만 뒤집는다.

interface RailElement {
  readonly textContent: string | null;
  readonly offsetHeight: number;
  readonly offsetWidth: number;
  readonly style: { getPropertyValue(name: string): string; setProperty(name: string, value: string): void };
  click(): void;
  closest(selector: string): RailElement | null;
  querySelector(selector: string): RailElement | null;
  querySelectorAll(selector: string): ArrayLike<RailElement>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  append(node: RailElement): void;
  remove(): void;
  innerHTML: string;
}
interface RailClick {
  /** 자판으로 눌렀으면 0 */
  readonly detail: number;
  readonly target: RailElement;
  readonly isTrusted: boolean;
  preventDefault(): void;
  stopPropagation(): void;
  stopImmediatePropagation(): void;
}
type ClickListener = (event: RailClick) => void;
type KeyListener = (event: { readonly key: string }) => void;
interface RailGlobals {
  document: {
    readonly activeElement: (RailElement & { blur(): void }) | null;
    querySelector(selector: string): RailElement | null;
    querySelectorAll(selector: string): ArrayLike<RailElement>;
    addEventListener(type: "click", listener: ClickListener, capture: true): void;
    removeEventListener(type: "click", listener: ClickListener, capture: true): void;
    addEventListener(type: "keydown", listener: KeyListener, capture: true): void;
    removeEventListener(type: "keydown", listener: KeyListener, capture: true): void;
    createElement(tag: "button"): RailElement;
  };
  readonly innerHeight: number;
  requestAnimationFrame(callback: () => void): number;
  getComputedStyle(node: RailElement): { position: string; display: string };
  localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  MutationObserver: new (listener: () => void) => {
    observe(node: RailElement, options: { attributeFilter: string[] }): void;
    disconnect(): void;
  };
}

const web = Platform.OS === "web" ? (globalThis as unknown as RailGlobals) : null;
const STORAGE_KEY = "material-you:rail";
const CHEVRON =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
const PUZZLE =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.39 4.39a1 1 0 0 0 1.68-.474 2.5 2.5 0 1 1 3.014 3.015 1 1 0 0 0-.474 1.68l1.683 1.682a2.414 2.414 0 0 1 0 3.414L19.61 15.39a1 1 0 0 1-1.68-.474 2.5 2.5 0 1 0-3.014 3.015 1 1 0 0 1 .474 1.68l-1.683 1.682a2.414 2.414 0 0 1-3.414 0L8.61 19.61a1 1 0 0 0-1.68.474 2.5 2.5 0 1 1-3.014-3.015 1 1 0 0 0 .474-1.68l-1.683-1.682a2.414 2.414 0 0 1 0-3.414L4.39 8.61a1 1 0 0 1 1.68.474 2.5 2.5 0 1 0 3.014-3.015 1 1 0 0 1-.474-1.68l1.683-1.682a2.414 2.414 0 0 1 3.414 0z"/></svg>';
/** 나무 목록을 펼쳤을 때 첫 줄 위에서 검색 칸까지 차지하는 높이 */
const TREE_HEAD = 90;
const LIST =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>';
/** 메뉴를 띄우는 도구. 누른 뒤에도 판을 열어 둔다. */
const MENU_TOOLS = '[data-testid="sidebar-hosts-trigger"], [data-testid="sidebar-help"]';
/** 머리글에 든 새 워크스페이스 단추. 단추라는 role이 없다. */
const CREATE = '[data-testid^="sidebar-project-new-worktree-"], [data-testid="sidebar-no-project-new-workspace"]';
/** 띄운 묶음에서 누르면 다른 화면으로 가는 단추. 더 보기나 줄의 메뉴를 누를 때는 묶음을 열어 둔다. */
const LEAVES = `${WORKSPACE}, ${NEW_ROW}, ${CREATE}, [${TREE}] [role="button"]:not([aria-expanded])`;
const ROW = `[role="button"], ${NEW_ROW}`;
const MENU_BUTTON = '[data-testid="wide-shell"] [data-testid="menu-button"]';
const SLOT = '[data-testid="wide-shell"] [data-testid="leading-region-slot"]';
const PANEL = '[data-testid="agent-list-panel"]';

export interface Rail {
  update(enabled: boolean): void;
  /** 화면이 새로 그려졌을 때 표시를 다시 단다. */
  mark(): void;
  dispose(): void;
}

/** 같은 값이면 쓰지 않는다. 다시 쓰기만 해도 브라우저가 스타일을 다시 계산한다. */
function write(node: RailElement, name: string, value: string): void {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
}
function writeStyle(node: RailElement, name: string, value: string): void {
  if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
}

function readJson(key: string): any {
  try {
    return JSON.parse(web?.localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

/** 창이 좁아 Paseo가 스스로 닫은 때는 true로 남는다. */
function userWantsOpen(): boolean {
  return readJson("panel-state")?.state?.desktop?.agentListOpen !== false;
}

function addMore(
  document: RailGlobals["document"],
  parent: RailElement | null,
  name: string,
  label: string,
  icon: string,
): void {
  if (!parent) return;
  const made = parent.querySelector(`[data-my-more="${name}"]`);
  if (made) {
    // 앱의 언어가 바뀌었을 수 있다.
    write(made, "aria-label", label);
    write(made, TIP_NAME, label);
    return;
  }
  const more = document.createElement("button");
  more.setAttribute("type", "button");
  more.setAttribute("data-my-more", name);
  more.setAttribute("aria-label", label);
  more.setAttribute(TIP_NAME, label);
  more.setAttribute("aria-expanded", "false");
  more.innerHTML = icon;
  parent.append(more);
}

/** 원래 요소에 표시만 달아 railCss가 그 값으로 그리게 한다. */
function markUsage(document: RailGlobals["document"]): void {
  const usage = document.querySelectorAll(
    `${PANEL} [data-testid="sidebar-usage-source"], ${PANEL} [data-testid="sidebar-usage-pinned-value"]`,
  );
  let source: RailElement | null = null;
  let highest: number | null = null;
  const show = () => {
    if (!source) return;
    write(source, "data-my-usage", highest === null ? "–" : String(highest));
    writeStyle(source, "--my-usage", String(Math.min(highest ?? 0, 100)));
  };
  for (const part of Array.from(usage)) {
    if (part.getAttribute("data-testid") === "sidebar-usage-source") {
      show();
      source = part;
      highest = null;
      continue;
    }
    // 5시간과 주간처럼 한도가 여럿이면 가장 많이 찬 것을 보인다.
    const percent = /(\d+)\s*%/.exec(part.textContent ?? "");
    if (percent) highest = Math.max(highest ?? 0, Number(percent[1]));
  }
  show();
}

/** 조건이 맞을 때만 펼침 단추를 둔다. */
function keepMore(wanted: boolean, ...[document, parent, name, label, icon]: Parameters<typeof addMore>): void {
  if (wanted) addMore(document, parent, name, label, icon);
  else parent?.querySelector(`[data-my-more="${name}"]`)?.remove();
}

/** 사용량 말고 막대에 필요한 표시. 새로 만드는 것은 펼침 단추뿐이다. */
function markRail(document: RailGlobals["document"]): void {
  const topRow = document.querySelector(`${PANEL} [data-testid="sidebar-top-chrome"] > div`);
  const hasPlugins = document.querySelector(`${PANEL} ${PLUGIN}`) !== null;
  keepMore(hasPlugins, document, topRow, "plugins", labelNow("plugins"), PUZZLE);
  const nav = document.querySelector(`${PANEL} [data-testid="sidebar-nav-scroll"] > div`);
  const chrome = topRow?.closest('[data-testid="sidebar-top-chrome"]');
  if (chrome) writeStyle(chrome, "--my-nav", `${nav?.offsetHeight ?? 0}px`);

  const column = document.querySelector(`${PANEL} div:has(> [data-testid="sidebar-footer"])`);
  // 막대에 그대로 줄여 넣을 수 없는 목록만 옆에 띄운다.
  const view = document.querySelector(`${PANEL} ${VIEW}`);
  const fits = view !== null && markTree(view as unknown as TreeElement);
  if (chrome) writeStyle(chrome, "--my-head", fits ? `${TREE_HEAD}px` : "");
  keepMore(view !== null && !fits, document, column, "view", labelNow("openList"), LIST);

  const panel = document.querySelector(PANEL);
  const tools = document.querySelector(`${PANEL} ${TOOLS}`);
  if (tools) {
    addMore(document, tools, "tools", labelNow("openTools"), CHEVRON);
    const items = Array.from(document.querySelectorAll(`${PANEL} ${TOOL}`));
    items.forEach((item, index) => writeStyle(item, "--my-tool", String(index)));
    writeStyle(tools, "--my-tools", String(items.length));
  }

  // 글자가 잘린 것에는 이름을 도움말로 단다. 워크스페이스는 Paseo가 카드를 띄우므로 달지 않는다.
  const name = (node: RailElement, text: string | null | undefined) => {
    if (text && !node.getAttribute("title")) write(node, TIP_NAME, text);
  };
  for (const item of Array.from(panel?.querySelectorAll(FOOTER_PLUGIN) ?? [])) {
    name(item, item.getAttribute("aria-label") ?? item.textContent);
  }
  for (const project of Array.from(panel?.querySelectorAll(PROJECT) ?? [])) {
    name(project, project.closest('[role="group"]')?.getAttribute("aria-label") ?? project.textContent?.trim());
  }
}

/** 점만 보이는 워크스페이스에 이름의 첫 글자를 단다. 같은 프로젝트 안에서 겹치면 한 글자를 더 붙인다. */
function markInitials(document: RailGlobals["document"]): void {
  const groups = new Map<RailElement | null, { status: RailElement; name: string }[]>();
  for (const row of Array.from(document.querySelectorAll(`${PANEL} ${WORKSPACE}`))) {
    const status = row.querySelector('[data-testid^="workspace-status-indicator-"]');
    const name = row.querySelector('[data-testid^="sidebar-workspace-title-"]')?.textContent?.trim();
    if (!status || !name) continue;
    const group = row.closest('[role="group"]');
    groups.set(group, [...(groups.get(group) ?? []), { status, name }]);
  }
  for (const rows of groups.values()) {
    const labels = initials(rows.map(({ name }) => name));
    for (const { status, name } of rows) {
      const label = labels.get(name);
      if (label) write(status, INITIAL, label);
    }
  }
}

function clearMarks(document: RailGlobals["document"]): void {
  clearStates(document);
  const view = document.querySelector(`[${TREE}]`);
  if (view) clearTree(view as unknown as TreeElement);
  for (const more of Array.from(document.querySelectorAll(MORE))) more.remove();
  for (const node of Array.from(document.querySelectorAll(`[${TIP_NAME}]`))) node.removeAttribute(TIP_NAME);
  for (const node of Array.from(document.querySelectorAll(`[${INITIAL}]`))) node.removeAttribute(INITIAL);
}

export function createRail(): Rail {
  if (!web) return { update() {}, mark() {}, dispose() {} };
  const { document, localStorage } = web;
  let enabled = false;
  let narrow = localStorage.getItem(STORAGE_KEY) === "1";
  let wasOpen = false;
  /** 펼친 사이드바의 폭 */
  let wideWidth = 0;
  let watched: RailElement | null = null;
  /** 닫힌 사이드바를 여는 우리 자신의 누르기 */
  let reopening = false;

  const paintStates = () => {
    const panel = document.querySelector(PANEL);
    if (panel) markStates(web as never, panel as unknown as TreeElement);
  };

  /** 지금 펼친 판의 이름 */
  let flyout: string | null = null;
  /** 사이드바 자리가 새로 그려져도 같은 표시를 잇는다. */
  const mark = () => {
    const rail = enabled && narrow;
    if (rail) {
      markInitials(document);
      // 새로 그려진 줄이 줄기 전의 모습으로 비치지 않게 바로 표시한다.
      const view = document.querySelector(`${PANEL} [${TREE}]`);
      if (view) markTree(view as unknown as TreeElement);
      paintStates();
    }
    for (const slot of Array.from(document.querySelectorAll(SLOT))) {
      if (rail) write(slot, RAIL_ATTRIBUTE, "");
      else slot.removeAttribute(RAIL_ATTRIBUTE);
      if (rail && flyout) write(slot, FLYOUT_ATTRIBUTE, flyout);
      else slot.removeAttribute(FLYOUT_ATTRIBUTE);
    }
  };
  const setFlyout = (name: string | null) => {
    flyout = name;
    mark();
    for (const more of Array.from(document.querySelectorAll(MORE))) {
      more.setAttribute("aria-expanded", String(more.getAttribute("data-my-more") === name));
    }
  };

  /** 사이드바가 자리를 차지하고 있는지. 닫히면 `absolute`가 되고, 집중 모드에서는 자리 자체가 사라진다. */
  const isOpen = () => {
    const slot = document.querySelector(SLOT);
    if (!slot) return false;
    const { position, display } = web.getComputedStyle(slot);
    return display !== "none" && position !== "absolute";
  };
  const annotate = () => {
    if (!narrow) return;
    if (section && !section.element.isConnected) closeSection();
    markUsage(document);
    markRail(document);
    markInitials(document);
    paintStates();
  };
  const paint = () => {
    if (enabled) annotate();
    if (enabled && narrow) {
      mark();
    } else {
      setFlyout(null);
      clearMarks(document);
      tips.hide();
    }
  };

  const flip = () => {
    if (section) closeSection();
    // 처음부터 접혀 있었다면 막대로 시작하고, 열려 있다가 접혔다면 폭을 바꾼다.
    if (wasOpen && !narrow) leaveSidebar(wideWidth);
    narrow = wasOpen ? !narrow : true;
    localStorage.setItem(STORAGE_KEY, narrow ? "1" : "0");
    paint();
  };

  /** 오른쪽에 띄운 묶음과, 닫을 때 다시 접어야 하는지 */
  let section: Section | null = null;
  let refold = false;
  const closeSection = () => {
    const head = section?.head;
    section?.close();
    section = null;
    if (refold && head?.isConnected && head.getAttribute("aria-expanded") === "true") head.click();
    refold = false;
    if (flyout === "tree") setFlyout(null);
    paint();
  };
  const showSection = (head: TreeElement) => {
    if (!enabled || !narrow || !head.isConnected) return;
    annotate();
    // 판이 막대 밖으로 나올 수 있게 먼저 자리를 연다.
    setFlyout("tree");
    section = openSection(head, web.innerHeight);
    if (section) tips.hide();
    else {
      // 띄울 줄이 없는 묶음(호스트 등)은 펼치기만 한다.
      refold = false;
      setFlyout(null);
    }
  };
  /** 누른 머리글이 초점을 쥔 채 판으로 옮겨 가면 테두리가 남는다. 자판으로 눌렀을 때는 초점을 지킨다. */
  const dropFocus = ({ detail }: RailClick) => {
    const { activeElement } = document;
    if (detail > 0 && activeElement && section?.element.contains(activeElement as unknown as TreeElement)) activeElement.blur();
  };
  /** 막대에서 묶음의 머리글을 누르면 접고 펴는 대신 묶음의 목록을 옆에 띄운다. */
  const onSectionClick = (event: RailClick) => {
    const target = event.target as unknown as TreeElement;
    const take = () => {
      event.preventDefault();
      event.stopPropagation();
    };
    if (section) {
      const { element, copy, head } = section;
      if (element.contains(target)) {
        const control = target.closest(`${ROW}, ${CREATE}, [tabindex="0"]`);
        if (control === head) {
          take();
          closeSection();
        } else if (control?.matches(LEAVES)) setTimeout(closeSection, 0);
        return;
      }
      if (copy.contains(target)) {
        take();
        closeSection();
        return;
      }
      closeSection();
    }
    const head = headOf(target);
    if (!head) return;
    if (head.getAttribute("aria-expanded") === "false") {
      // 접힌 묶음에는 보고 있는 줄 말고는 없다. 펼친 뒤 띄우고, 닫을 때 다시 접는다.
      take();
      head.click();
      refold = true;
      setTimeout(() => {
        showSection(head);
        dropFocus(event);
      }, 100);
      return;
    }
    showSection(head);
    if (!section) return;
    take();
    dropFocus(event);
  };

  const onClick: ClickListener = (event) => {
    if (enabled && !reopening && wasOpen && event.target.closest(MENU_BUTTON) && isOpen()) {
      event.preventDefault();
      // 설정 창처럼 같은 문서를 듣는 다른 코드도 이 누르기에는 할 일이 없다.
      event.stopImmediatePropagation();
      flip();
      return;
    }
    if (!enabled || !narrow || !event.isTrusted) return;
    const name = event.target.closest(MORE)?.getAttribute("data-my-more");
    if (name) {
      setFlyout(flyout === name ? null : name);
      return;
    }
    // 작업표시줄처럼 도구를 고르거나 바깥을 누르면 닫는다.
    // 플러그인 화면은 안에서 펼치고 접는 일이 있어 그대로 둔다.
    if (flyout && flyout !== "tree" && !event.target.closest(`${MENU_TOOLS}, ${VIEW}`)) setFlyout(null);
    onSectionClick(event);
  };
  const onKey: KeyListener = (event) => {
    if (event.key !== "Escape") return;
    if (section) closeSection();
    else if (flyout) setFlyout(null);
  };
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);

  const check = () => {
    if (!enabled) return;
    const slot = document.querySelector(SLOT);
    if (slot !== watched) {
      observer.disconnect();
      if (slot) observer.observe(slot, { attributeFilter: ["class", "style"] });
      watched = slot;
    }
    if (!slot) return;
    const { position, display } = web.getComputedStyle(slot);
    // 집중 모드에서는 자리 자체가 사라진다. 그때는 막대도 함께 숨긴다.
    if (display === "none") return;
    if (position !== "absolute") {
      wasOpen = true;
      if (!narrow) wideWidth = slot.offsetWidth;
      annotate();
      return;
    }
    if (userWantsOpen()) return;
    const button = document.querySelector(MENU_BUTTON);
    if (!button) return;
    flip();
    wasOpen = false;
    reopening = true;
    button.click();
    reopening = false;
    follow(Date.now() + 400);
  };
  /** 다시 열린 목록은 사용량 같은 값을 조금 늦게 그린다. 그 사이 빈 고리가 보이지 않게 바로 표시한다. */
  const follow = (until: number) => {
    if (!enabled || Date.now() > until) return;
    annotate();
    web.requestAnimationFrame(() => follow(until));
  };
  const observer = new web.MutationObserver(check);
  const tips = createRailTips();
  const stopStates = onWorkspaceStates(() => {
    if (enabled && narrow) paintStates();
  });

  return {
    mark,
    update(next) {
      if (enabled !== next) {
        enabled = next;
        wasOpen = false;
        paint();
      }
      check();
    },
    dispose() {
      if (section) closeSection();
      enabled = false;
      observer.disconnect();
      stopStates();
      tips.dispose();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
      paint();
    },
  };
}
