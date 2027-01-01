import { Platform } from "react-native";
import { CHAT_CARD, CHAT_GHOST, CHAT_OPEN, type ChatEl, chatGhostCss, copyChat } from "./chat-ghost";
import { ENTER, SHAPE } from "./material-css";
import { createVars } from "./vars";

// Paseo는 칸을 나누거나 사이드바를 접을 때 배치를 한 번에 바꾼다. 바뀌기 전의 자리를 기억해 두었다가
// 옛 자리에서 새 자리로 움직여 보이게 한다. 실제 크기는 한 번만 바뀌므로 터미널도 한 번만 다시 맞춘다.

type Frame = Record<string, string | number>;
interface Timing {
  duration: number;
  delay?: number;
  easing?: string;
  fill?: "backwards" | "forwards" | "both";
  pseudoElement?: string;
}
interface Motion {
  startTime: number | null;
  currentTime: number | null;
  cancel(): void;
  finished: Promise<unknown>;
  ready: Promise<unknown>;
}
interface El extends ChatEl<El> {
  isConnected: boolean;
  offsetLeft: number;
  offsetTop: number;
  offsetWidth: number;
  offsetHeight: number;
  offsetParent: El | null;
  parentElement: El | null;
  children: ArrayLike<El>;
  matches(selector: string): boolean;
  style: { cssText: string; transform: string };
  scrollTop: number;
  scrollHeight: number;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  hasAttribute(name: string): boolean;
  querySelector(selector: string): El | null;
  querySelectorAll(selector: string): ArrayLike<El>;
  closest(selector: string): El | null;
  contains(node: El): boolean;
  cloneNode(deep: boolean): El;
  append(child: El): void;
  remove(): void;
  replaceWith(node: El): void;
  animate(frames: Frame[], timing: Timing): Motion;
}
interface Input {
  target: El;
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}
interface Observer {
  observe(target: El): void;
  disconnect(): void;
}
interface MotionGlobals {
  document: {
    documentElement: El;
    body: El;
    timeline: { currentTime: number | null };
    querySelector(selector: string): El | null;
    querySelectorAll(selector: string): ArrayLike<El>;
    createElement(tag: "div"): El;
    addEventListener(type: string, listener: (event: Input) => void, capture: true): void;
    removeEventListener(type: string, listener: (event: Input) => void, capture: true): void;
  };
  matchMedia(query: string): { matches: boolean };
  getComputedStyle(node: El, pseudoElement?: string): { content: string; width: string; height: string; clipPath: string; borderTopLeftRadius: string; overflowX: string };
  setTimeout(task: () => void, ms: number): number;
  clearTimeout(timer: number): void;
  ResizeObserver: new (callback: () => void) => Observer;
  MutationObserver: new (callback: () => void) => {
    observe(target: El, options: { childList: true; subtree: true }): void;
    disconnect(): void;
  };
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Placed {
  el: El;
  rect: Rect;
}
/** 칸이 하나면 제목 줄이 칸 안에 들어온다. `rect`는 제목 줄을 뺀 자리이고 `top`은 그 줄이 차지한 높이다. */
interface Pane extends Placed {
  top: number;
  /** 가운데에 맞춰진 대화의 왼쪽 끝이 칸에서 떨어진 거리. 대화가 없으면 null */
  inset: number | null;
  /** 대화의 오른쪽 끝이 칸의 오른쪽 끝에서 떨어진 거리 */
  gap: number;
  /** 대화의 입력창. 폭이 달라지면 왼쪽 여백도 달라진 것이다. */
  chat: El | null;
  outline: boolean;
  /** 턴 목록의 세로 가운데. 눈금이 가운데에 모여 있다. */
  rail: number | null;
  /** 대화가 보이는 상자의 위쪽 끝 */
  view: number | null;
  /** 제목과 탭 줄을 뺀 안쪽(대화, 터미널)의 자리 */
  body: Rect | null;
}
interface Snapshot {
  /** 이 값이 달라질 때만 움직인다. 경계선을 끌거나 창 크기를 바꾸는 동안에는 손을 바로 따라가야 한다. */
  key: string;
  canvas: Placed;
  panes: Map<string, Pane>;
  header: Placed | null;
  /** `ROOF` 가운데 지금 높이 */
  roof: number;
  side: Placed | null;
  explorer: Placed | null;
}

const web = Platform.OS === "web" ? (globalThis as unknown as MotionGlobals) : null;
const SLIDE_ATTRIBUTE = "data-material-you-slide";
/** 사이드바 자리에 다는 표시. 이름이 루트와 같으면 `> div` 규칙 때문에 화면의 모든 `div`를 다시 계산한다. */
const SLOT_SLIDE = "data-my-slide";
const GHOST = "data-my-ghost";
/** 닫힌 탐색기의 사본. 제목 줄과 한 띠로 이어져 있었으면 값이 `band`다. */
const EXPLORER_GHOST = "data-my-explorer-ghost";
const EXPLORER = '[data-testid="file-explorer-panel"]';
/** 한 줄 제목이 없어질 때 그 바탕 대신 세우는 띠. 모양은 배치마다 달라 `web.ts`가 정한다. */
export const BAND = "data-my-band";
/** 작업 영역 위쪽에 놓이는 것의 높이: 한 줄 제목, 칸을 나눴을 때 칸 밖에 나온 두 줄 제목, 테두리뿐일 때 */
export const ROOF = { title: 36, tall: 64, rim: 3 } as const;
const TABS = '[data-testid="workspace-tabs-scroll"]';
/** WebGL로 그린 화면은 복제하면 비어 있다. */
const TERMINAL_CANVAS = ".xterm canvas";
const HEAVY = "iframe, webview, video, audio, object, embed";
/** 넓은 판이 한 프레임에 너무 멀리 뛰지 않을 만큼 */
export const MOVE_MS = 260;
const ENTER_MS = 220;
const ENTER_DELAY_MS = 120;
/** 좁아지는 칸의 안쪽을 옛 폭으로 붙들어 두는 시간. 이때면 칸이 거의 다 줄어 있다. */
const HOLD_MS = 185;
const HOLD = "data-my-hold";
/** 제목 줄을 품은 채 움직이는 칸 */
const TITLED = "data-my-titled";
/** 움직임이 끝날 무렵 여백이 바뀌면 이만큼 더 걸려 옮긴다. */
const LATE_MS = 180;
/** Paseo가 대화의 여백을 마저 정하기를 기다리는 시간 */
const WAIT_MS = 300;
const EXIT_MS = 150;
/** 닫히는 칸이 먼저 줄어든 뒤 이웃이 미끄러진다. */
const AFTER_EXIT_MS = 120;
/** Paseo가 새 칸의 크기를 한두 프레임 늦게 정한다. 그동안 달라지는 자리는 같은 움직임으로 본다. */
const SETTLE_MS = 100;
const STEPS = 16;
const EASE = "cubic-bezier(0.2, 0, 0, 1)";

const SHELL = '[data-testid="wide-shell"]';
const SLOT = '[data-testid="leading-region-slot"]';
const PANE = '[data-testid="split-group-child"] [data-testid^="workspace-pane-"]';
const HEADER_ID = "composer-dock-header";
const HEADER = `[data-testid="${HEADER_ID}"]`;
const TALL_HEADER = '[data-testid="compact-header-bar-groups"]';
const COMPOSER = '[data-testid="message-input-root"]';
const SCROLLBAR = '[data-testid="workspace-overlay-scrollbar"]';
/** 대화 왼쪽의 턴 목록. 칸이 좁으면 Paseo가 없애고 대화의 여백도 줄인다. */
const OUTLINE = '[data-testid="chat-outline-rail"]';
/** 스크롤바에서 눈에 보이는 막대. Paseo가 자리를 인라인 `translateY`로 적는다. */
const GRAB = '[data-testid="workspace-overlay-scrollbar-grab"]';
/** 줄이 다시 나뉘는 동안 Paseo가 막대의 자리를 여러 번 고쳐 적는다. 그것이 끝나기를 기다리는 시간 */
const GRAB_WAIT_MS = 80;
/** 대화의 높이와 스크롤 자리가 이 간격으로 두 번 같으면 다 정해진 것으로 본다. */
const GRAB_CHECK_MS = 50;
const GRAB_MS = 160;
const EDGES = `${SCROLLBAR}, ${OUTLINE}`;
const CHAT_SCROLL = '[data-testid="agent-chat-scroll"]';
const TABS_ROW = '[data-testid="workspace-tabs-row"]';
/** 대화에서 오른쪽 끝에 붙는 것 */
const BUBBLE = '[data-testid="user-message"]';
/**
 * 폭이 바뀐 대화의 옛 글과 새 글을 겹쳐 넘기는 시간. 새 글이 거의 다 보인 뒤에 옛 글이 빠져야 그 사이에 대화가
 * 옅어져 깜빡이지 않는다. 오래 겹치면 표의 같은 숫자가 두 곳에 보이므로, 칸이 빨리 움직이는 동안 짧게 바꾼다.
 */
const NEW_TEXT_MS = 40;
const OLD_TEXT_MS = 40;
const NEW_TEXT_DELAY_MS = 50;
const OLD_TEXT_DELAY_MS = 68;
/** 누른 뒤 이 안에 바뀐 배치는 그 누름 때문으로 본다. */
const PRESS_MS = 1000;
/** 좁아질 때 Paseo가 입력창의 안내 글을 짧은 것으로 바꾸기를 기다리는 시간. 그동안 두 줄이 되지 않게 한다. */
const PROMPT_MS = 60;
const HANDLES = '[data-testid="workspace-split-resize-handle"]';

/** 막대 아이콘의 가운데(20px)와 펼친 사이드바 아이콘의 가운데(24px)의 차이 */
export const RAIL_SHIFT = 4;
/** 막대와 펼친 사이드바에서 자리나 모양이 다른 것 */
const CHANGING = [
  '[data-testid="sidebar-top-chrome"] [role="button"]:not([data-testid="menu-button"])',
  '[data-my-more="plugins"]',
  '[data-testid="sidebar-usage"]',
  '[data-testid="sidebar-project-list"]',
  '[data-testid="sidebar-no-project-group"]',
  '[data-testid^="sidebar-status-group-"]',
  '[data-testid="plugin-sidebar-view"]',
  '[data-testid="sidebar-footer-bottom-line"] > *',
].join(", ");

/** `EASE`의 값. 안쪽 내용을 되돌리는 배율은 곡선이 달라 직접 계산해 프레임으로 넘긴다. */
export function ease(time: number): number {
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const middle = (low + high) / 2;
    const x = 3 * (1 - middle) ** 2 * middle * 0.2 + middle ** 3;
    if (x < time) low = middle;
    else high = middle;
  }
  return 3 * (1 - low) * low ** 2 + low ** 3;
}
export const CURVE = Array.from({ length: STEPS + 1 }, (_, i) => ease(i / STEPS));

export function motionCss(on: string): string {
  const slide = `${on}[${SLIDE_ATTRIBUTE}] ${SHELL}`;
  // 막대의 폭 규칙(railCss)과 우선순위가 같아야 뒤에 적힌 이 규칙이 이긴다.
  const panel = `${on} ${SHELL} ${SLOT}[${SLOT_SLIDE}] [data-testid="agent-list-panel"]`;
  const still = "@media (prefers-reduced-motion: no-preference)";
  return [
    // 물려주면 값이 바뀔 때마다 사이드바의 모든 요소를 다시 계산하므로, 쓰는 요소마다 직접 적는다.
    ...["--my-slide", "--my-slide-to", "--my-hold", "--my-title"].map(
      (name) => `@property ${name} { syntax: "<length>"; inherits: false; initial-value: 0px; }`,
    ),
    // 자리는 이미 새 폭으로 잡아 두고, 사이드바의 판만 넓은 쪽 폭으로 두었다가 밀어 넣거나 뺀다.
    `${slide} [data-testid="leading-region-slot"] { z-index: 1; width: var(--my-slide-to) !important; flex: none; }`,
    `${panel} { width: var(--my-slide) !important; min-width: 0 !important; overflow: hidden; }`,
    `${panel} > div { width: var(--my-slide-to) !important; min-width: 0 !important; }`,
    `${slide} [data-testid="workspace-shell"] { clip-path: none; }`,
    `[${HOLD}] { width: var(--my-hold) !important; min-width: 0 !important; max-width: none !important; align-self: flex-start !important; }`,
    // 제목 줄은 칸과 따로 움직이므로 그 높이까지는 옆으로 넘쳐도 자르지 않는다. 움직임의 프레임에 적으면 배율이
    // 2배인 화면에서 Chromium이 높이를 절반으로 읽어 제목 줄의 아래쪽이 잘린다.
    `[${TITLED}] { overflow: visible !important; clip-path: polygon(-9999px -9999px, 9999px -9999px, 9999px var(--my-title), 100% var(--my-title), 100% 100%, 0 100%, 0 var(--my-title), -9999px var(--my-title)) !important; }`,
    `${slide} [data-testid="dock-divider-right"], ${slide} [data-testid="left-sidebar-resize-handle"] { opacity: 0; }`,
    `[${GHOST}] { background: color-mix(in srgb, var(--my-surface0, transparent) 90%, transparent); border-radius: ${SHAPE.large}px; }`,
    `[${EXPLORER_GHOST}] { background: var(--colors-surface-sidebar) !important; }`,
    `[${EXPLORER_GHOST}="band"] [data-testid="workspace-tabs-row"] { border-bottom-color: transparent; }`,
    chatGhostCss,
    `@keyframes material-you-pop { from { opacity: 0; translate: -8px 0; } }`,
    `@keyframes material-you-fade { from { opacity: 0; } }`,
    `${still} { ${on} [data-testid="split-drop-preview"] {
      transition: left ${MOVE_MS}ms ${EASE}, top ${MOVE_MS}ms ${EASE}, width ${MOVE_MS}ms ${EASE}, height ${MOVE_MS}ms ${EASE};
      animation: material-you-fade 120ms ease-out; } }`,
  ].join("\n");
}

/** 옆으로 펼쳐지는 판에 붙이는 규칙 */
export const popIn = `animation: material-you-pop 250ms ${ENTER};`;

/** 진행 중인 변형을 뺀, 배치상의 자리 */
function layout(el: El): Rect {
  let x = 0;
  let y = 0;
  for (let node: El | null = el; node; node = node.offsetParent) {
    x += node.offsetLeft;
    y += node.offsetTop;
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}
const place = (el: El | null | undefined): Placed | null =>
  el && el.offsetHeight > 0 ? { el, rect: layout(el) } : null;
const same = (a: Rect, b: Rect) =>
  Math.abs(a.x - b.x) < 1 &&
  Math.abs(a.y - b.y) < 1 &&
  Math.abs(a.w - b.w) < 1 &&
  Math.abs(a.h - b.h) < 1;

/** 흐려지는 사본(`chat-ghost.ts`)을 뺀, 진짜 화면의 요소 */
const live = (el: El, selector: string) =>
  Array.from(el.querySelectorAll(selector)).filter((node) => !node.closest(`[${CHAT_GHOST}]`));

const middle = (el: El | undefined) => {
  const at = place(el)?.rect;
  return at ? at.y + at.h / 2 : null;
};
const grabShift = (grab: El) => Number.parseFloat(/translateY\(([-\d.]+)px/.exec(grab.style.transform)?.[1] ?? "0");
/** 움직임을 뺀, 막대의 화면 자리 */
const grabTop = (grab: El) => layout(grab).y + grabShift(grab);
const grabOf = (el: El) => live(el, GRAB).find((node) => node.offsetHeight > 0);

function withoutHeader({ el, rect }: Placed): Pane {
  const children = Array.from(el.children);
  const index = children.findIndex(
    (child) => child.getAttribute("data-testid") === HEADER_ID || child.querySelector(HEADER),
  );
  const top = index < 0 ? 0 : (children[index + 1]?.offsetTop ?? 0);
  const chat = place(el.querySelector(COMPOSER));
  const body = place(children[children.length - 1])?.rect ?? null;
  const outline = live(el, OUTLINE);
  const view = chat && (place(live(el, CHAT_SCROLL).find((node) => node.offsetHeight > 0))?.rect.y ?? null);
  return { el, top, body, chat: chat && chat.el, outline: outline.length > 0, rail: middle(outline[0]), view, inset: chat && chat.rect.x - rect.x, gap: chat ? rect.x + rect.w - chat.rect.x - chat.rect.w : 0, rect: { ...rect, y: rect.y + top, h: rect.h - top } };
}

export interface MotionEngine {
  update(enabled: boolean): void;
  dispose(): void;
}

export function createMotion(railAttribute: string): MotionEngine {
  if (!web) return { update() {}, dispose() {} };
  const { document } = web;
  const root = document.documentElement;
  let enabled = false;
  let last: Snapshot | null = null;
  let from: { shot: Snapshot; until: number } | null = null;
  let running: Motion[] = [];
  let watched = new Set<El>();
  /** 움직이는 동안만 세워 둔 것을 치우는 일. 두 번 불려도 된다. */
  let clear: (() => void)[] = [];
  /** 움직이는 칸에게 대화의 여백이 바뀌었음을 알리는 일 */
  let follow: (() => void)[] = [];
  /** 대화마다 칸의 폭에 따라 정해진 여백. 다음에 같은 폭이 될 때 처음부터 그 자리로 움직인다. */
  type Gutter = { inset: number; gap: number; outline: boolean };
  const settled = new WeakMap<El, Map<number, Gutter>>();
  /** 턴 목록이 있던 대화가 그 폭에서 갖는 여백. 대화가 달라도 같아서, 처음 여닫는 대화에 쓴다. */
  const outlined = new Map<number, Gutter>();
  /** 탐색기 안의 스크롤 자리. 닫힌 뒤에는 0으로 읽혀서 미리 적어 둔다. */
  const scrolled = new WeakMap<El, number>();
  const onScroll = ({ target }: Input) => {
    if (last?.explorer?.el.contains(target)) scrolled.set(target, target.scrollTop);
  };
  /** 탐색기 탭의 폭. 닫히면 Paseo가 폭 0에 맞춰 다시 정하므로, 닫는 단추나 단축키를 누를 때 적어 둔다. */
  let tabWidths: number[] = [];
  /** 누르던 때의 대화 스크롤 자리. 폭이 바뀌면 브라우저가 바로 고쳐 놓아 옛 자리를 알 수 없다. */
  let pressed: { at: number; tops: Map<El, number>; grabs: Map<El, number> } | null = null;
  const onPress = ({ key, ctrlKey, metaKey, altKey }: Input) => {
    if (!last || (key && !ctrlKey && !metaKey && !altKey && key !== "Enter" && key !== " ")) return;
    const chats = [...last.panes.values()].flatMap(({ el, chat }) => (chat ? live(el, CHAT_SCROLL) : []));
    const grabs = [...last.panes.values()].flatMap(({ el }) => grabOf(el) ?? []);
    pressed = {
      at: Date.now(),
      tops: new Map(chats.map((el) => [el, el.scrollTop])),
      grabs: new Map(grabs.map((el) => [el, grabTop(el)])),
    };
    if (!last.explorer) return;
    tabWidths = Array.from(last.explorer.el.querySelector(TABS)?.children ?? [], (tab) => tab.offsetWidth);
  };

  function snapshot(): Snapshot | null {
    const canvas = Array.from(document.querySelectorAll(`${SHELL} [data-testid="workspace-shell"]`))
      .map(place)
      .find((item) => item !== null);
    if (!canvas) return null;
    const panes = new Map<string, Pane>();
    for (const el of Array.from(canvas.el.querySelectorAll(PANE))) {
      const item = place(el);
      if (item) panes.set(el.getAttribute("data-testid") ?? "", withoutHeader(item));
    }
    const header = Array.from(canvas.el.querySelectorAll(HEADER)).find((el) => el.offsetHeight > 0);
    const tall = Array.from(canvas.el.querySelectorAll(TALL_HEADER)).some((el) => el.offsetHeight > 0 && !el.closest(PANE));
    const side = place(document.querySelector(`${SHELL} [data-testid="agent-list-panel"]`));
    const explorer = place(
      Array.from(document.querySelectorAll(`${SHELL} ${EXPLORER}`)).find(
        (el) => el.offsetHeight > 0,
      ),
    );
    const sideState = side ? (side.el.closest(SLOT)?.hasAttribute(railAttribute) ? "rail" : "wide") : "none";
    return {
      key: [...panes.keys(), sideState, explorer ? "explorer" : ""].join("|"),
      canvas,
      panes,
      header: place(header),
      roof: header ? ROOF.title : tall ? ROOF.tall : ROOF.rim,
      side,
      explorer,
    };
  }

  const play = (el: El, frames: Frame[], timing: Timing) => {
    const motion = el.animate(frames, timing);
    motion.finished.catch(() => {});
    motion.ready.catch(() => {});
    running.push(motion);
    return motion;
  };
  const vars = createVars("data-my-slide-vars");
  let sliding: El | null = null;
  /** 미끄러지는 사이드바 자리. 칸의 규칙은 루트의 표시를 본다. */
  const setSliding = (slot: El | null) => {
    if (sliding !== slot) sliding?.removeAttribute(SLOT_SLIDE);
    sliding = slot;
    if (slot) {
      root.setAttribute(SLIDE_ATTRIBUTE, "");
      slot.setAttribute(SLOT_SLIDE, "");
    } else root.removeAttribute(SLIDE_ATTRIBUTE);
  };
  const stop = () => {
    for (const motion of running) motion.cancel();
    running = [];
    for (const task of clear) task();
    clear = [];
    follow = [];
  };

  /**
   * 판은 옛 자리에서 새 자리로 늘이고, 안쪽은 거꾸로 되돌려 글자가 찌그러지지 않게 한다.
   * `newTitle`이면 제목 줄이 방금 생긴 것이라, 제자리에 두지 않고 판의 위쪽 끝에 붙어 내려오게 한다.
   */
  function movePane(pane: Pane, before: Pane, delay: number, newTitle: boolean, steady: boolean) {
    const { rect: was, inset: wasInset, body: wasBody } = before;
    const { el, rect: to, top, inset, body: toBody } = pane;
    if (same(was, to) || to.w < 2 || to.h < 2) return;
    const children = Array.from(el.children);
    const body = children[children.length - 1];
    // 대화는 붙들지 않는다. 입력창은 폭을 이어 가고, 글은 옛 모습에서 새 모습으로 겹쳐 넘긴다.
    const rewrap = body && pane.chat && wasInset !== null && Math.abs(to.w - was.w) >= 1 && !body.querySelector(".xterm") ? body : null;
    // 제목이 한 줄과 두 줄 사이에서 바뀌면 그 위의 높이도 달라진다. 안쪽이 칸의 위쪽 끝을 따라가면 대화가 뚝
    // 떨어졌다 올라오므로, 대화는 아래쪽 끝을, 나머지는 위쪽 끝을 옛 자리에서 이어지게 한다.
    const drop =
      !wasBody || !toBody ? null : inset === null ? wasBody.y - toBody.y : wasBody.y + wasBody.h - toBody.y - toBody.h;
    /** 본문의 안쪽이 배치된 자리에서 세로로 벗어나 보이는 거리 */
    const sunk = (index: number) => (drop ?? was.y - to.y) * (1 - (CURVE[index] ?? 1));
    // 칸이 늘어나 보이기 전에 재야 자리가 맞는다.
    const raised = before.view !== null && pane.view !== null ? before.view - pane.view - sunk(0) : 0;
    const ghost = rewrap && ghostOf(rewrap, was.w, delay, raised);
    const card = rewrap && pane.chat?.children[0]?.children[0]?.children[0];
    if (card) {
      card.setAttribute(CHAT_CARD, "");
      clear.push(() => card.removeAttribute(CHAT_CARD));
    }
    /** 움직임이 끝난 뒤의 칸은 제자리에 있다. */
    const spot = (index: number) => {
      const e = CURVE[index] ?? 1;
      const w = was.w + (to.w - was.w) * e;
      const h = was.h + (to.h - was.h) * e;
      return { e, x: (was.x - to.x) * (1 - e), y: (was.y - to.y) * (1 - e), w, sx: w / to.w, sy: h / to.h };
    };
    const outer = play(
      el,
      CURVE.map((_, i) => {
        const { x, y, sx, sy } = spot(i);
        return {
          transformOrigin: `0 ${top}px`,
          transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})`,
          ...(top > 0 ? {} : { overflow: "hidden" }),
        };
      }),
      { duration: MOVE_MS, delay, fill: "backwards" },
    );
    if (top > 0) {
      vars.set(el, "--my-title", `${top}px`);
      el.setAttribute(TITLED, "");
      const done = () => el.removeAttribute(TITLED);
      clear.push(done);
      outer.finished.then(done, () => {});
    }
    /** 칸이 움직이기 시작한 뒤로 지난 시간 */
    const elapsed = () =>
      outer.startTime === null ? 0 : Math.max(0, Number(document.timeline.currentTime ?? 0) - outer.startTime - delay);
    /** 칸과 같은 박자로 움직인다. 도중에 시작해도 칸과 시각이 맞는다. */
    const along = (node: El, frame: (index: number) => Frame) => {
      const motion = play(node, CURVE.map((_, i) => frame(i)), {
        duration: MOVE_MS,
        delay,
        fill: "both",
      });
      // 칸이 아직 그려지기 전이면 시작 시각이 없다. 그대로 두면 이것만 몇 프레임 늦게 시작해 칸과 어긋난다.
      // 취소된 움직임은 시각을 적으면 되살아나므로 건드리지 않는다.
      const sync = () => {
        if (outer.startTime !== null && motion.currentTime !== null && motion.startTime !== outer.startTime) motion.startTime = outer.startTime;
      };
      if (outer.startTime !== null) sync();
      else outer.ready.then(sync, () => {});
      return motion;
    };

    const isTitle = (child: El) => top > 0 && child.offsetTop < top;
    // 좁아질 때 안쪽을 바로 새 폭으로 두면 칸이 줄어드는 동안 대화가 오른쪽 끝에서 떨어져 보인다.
    // 칸이 거의 줄어들 때까지 옛 폭으로 두고 넘치는 만큼만 가린다.
    let held = !rewrap && steady && to.w < was.w - 1 && body ? [body] : [];

    // 칸이 좁으면 턴 목록이 없어지면서 대화의 여백도 준다. Paseo는 여백을 한 박자 늦게 바꾸므로, 그 폭의 여백을 이미
    // 알면(`known`) 처음부터 그 자리로 움직이고, 모르면 바뀐 때부터 `drift`가 새 자리로 데려간다.
    const width = Math.round(to.w);
    const known = pane.chat && (settled.get(pane.chat)?.get(width) ?? (before.outline ? outlined.get(width) : undefined));
    /** 움직임을 짤 때의 배치와, 그 움직임이 끝나는 자리 */
    const drawn = { inset: held.length > 0 ? wasInset : inset, wide: card?.offsetWidth ?? 0 };
    const goal = { inset: known?.inset ?? drawn.inset ?? 0, gap: known?.gap ?? pane.gap };
    const start = wasInset ?? inset ?? 0;
    const path = (index: number) => start + (goal.inset - start) * (CURVE[index] ?? 1);
    /** 안쪽 내용의 왼쪽 끝을 배치된 자리에서 옮겨 둘 거리. 대화가 없으면 가운데를, 탭 줄과 터미널은 왼쪽을 붙든다. */
    const shift = (child: El, index: number) => {
      if (child !== body || child.querySelector(".xterm")) return 0;
      if (drawn.inset !== null) return path(index) - drawn.inset;
      return held.length > 0 ? 0 : (spot(index).w - to.w) / 2;
    };

    let inside: Motion[] = [];
    const faded = new Map<El, Motion>();
    /** 칸의 끝에 붙여 둔 스크롤바와 턴 목록 */
    let pinned = new Set<El>();
    /** 대화와 입력창의 폭. 왼쪽 끝은 `path`를, 오른쪽 끝은 칸을 따라간다. */
    const column = (i: number) => spot(i).w - (before.gap + (goal.gap - before.gap) * spot(i).e) - path(i);
    /** 입력창은 판을 가로로 늘이고 안쪽은 되돌린다. 모서리는 늘어난 만큼 미리 줄여 둥글기를 지킨다. */
    const arrangeComposer = () => {
      const { wide } = drawn;
      if (!card || wide < 2) return;
      const grow = (i: number) => column(i) / wide;
      const round = Number.parseFloat(web!.getComputedStyle(card).borderTopLeftRadius) || 0;
      inside.push(
        along(card, (i) => ({ transformOrigin: "0 0", transform: `scaleX(${grow(i)})` })),
        along(card, (i) => ({ borderRadius: `${round / grow(i)}px / ${round}px` })),
      );
      for (const line of Array.from(card.children)) {
        inside.push(along(line, (i) => ({ transformOrigin: `${-line.offsetLeft}px 0`, transform: `scaleX(${1 / grow(i)})` })));
        const end = line.children.length > 1 ? line.children[line.children.length - 1] : null;
        if (end) inside.push(along(end, (i) => ({ translate: `${column(i) - wide}px 0` })));
      }
    };
    /** 스크롤바는 칸의 오른쪽 끝에, 턴 목록은 왼쪽 끝에 붙어 있어야 한다. 아직 붙이지 않은 것만 맞춘다. */
    const pin = () => {
      if (!body) return;
      const { x, w } = layout(body);
      for (const node of live(body, EDGES)) {
        if (pinned.has(node)) continue;
        pinned.add(node);
        if (!node.matches(OUTLINE)) {
          const at = layout(node);
          if (Math.abs(at.x + at.w - x - w) > 2) continue;
          inside.push(along(node, (i) => ({ translate: `${spot(i).w - w - shift(body, i)}px 0` })));
          continue;
        }
        const at = middle(node);
        const off = at !== null && before.rail !== null ? before.rail - at - sunk(0) : 0;
        inside.push(along(node, (i) => ({ translate: `${-shift(body, i)}px ${off * (1 - spot(i).e)}px` })));
        const leaving = known?.outline === false;
        if (faded.has(node) || (!leaving && before.outline)) continue;
        // 사본에도 들어 있으면 그쪽이 흐려진다.
        const frames = leaving ? [{ opacity: ghost?.el ? 0 : 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }];
        faded.set(node, play(node, frames, { duration: HOLD_MS - 45, fill: "both" }));
      }
    };
    const arrange = () => {
      const old = inside;
      const slipAt = (i: number) => (drop === null ? 0 : drop * (1 - spot(i).e) - spot(i).y);
      inside = children.map((child) => {
        const title = isTitle(child);
        return along(child, (i) => {
          const { x, y, sx, sy } = spot(i);
          const dx = title ? -x : shift(child, i);
          const dy = title && !newTitle ? -y : 0;
          return {
            clipPath: "inset(0px -9999px -9999px)",
            transformOrigin: `${-child.offsetLeft}px ${top - child.offsetTop}px`,
            transform: `translate(${dx / sx}px, ${dy / sy}px) scale(${1 / sx}, ${1 / sy})`,
          };
        });
      });
      if (body && !isTitle(body) && drop !== null) {
        // 대화의 위아래는 본문 상자가 아니라 그 안쪽을 민다. 상자는 제자리에서 제목과 탭 줄로 넘친 만큼을 가린다.
        // 가리는 양(clip-path)을 움직이면 배율이 2배인 화면에서 Chromium이 덜 가려, 글자가 제목 위로 올라온다.
        for (const part of Array.from(body.children)) {
          inside.push(along(part, (i) => ({ translate: `0 ${slipAt(i)}px` })));
        }
      }
      for (const child of children) {
        // 탭 줄의 오른쪽 단추는 칸의 오른쪽 끝을 따라간다.
        const row = isTitle(child) || child === body ? null : child.querySelector(TABS_ROW);
        const end = row && row.children.length > 1 ? row.children[row.children.length - 1] : null;
        if (end) inside.push(along(end, (i) => ({ translate: `${spot(i).w - to.w}px 0` })));
      }
      if (rewrap && pane.chat) {
        arrangeComposer();
        const { wide } = drawn;
        // 대화 상자는 새 폭에서 잘리므로 그 밖으로는 내보내지 않는다.
        for (const bubble of live(rewrap, BUBBLE)) {
          inside.push(along(bubble, (i) => ({ translate: `${Math.min(0, column(i) - wide)}px 0` })));
        }
      }
      const copy = ghost?.el;
      if (ghost && copy) {
        const slid = (drawn.inset ?? 0) - ghost.inset;
        inside.push(along(copy, () => ({ translate: `${slid}px 0` })));
        // 사본의 턴 목록은 글을 따라가지 않고, 흐려질 때까지 칸의 왼쪽 끝에 그대로 둔다.
        const rail = copy.querySelector(OUTLINE);
        if (rail) {
          const at = middle(rail);
          const off = at !== null && before.rail !== null ? before.rail - at : sunk(0);
          inside.push(along(rail, (i) => ({ translate: `${-shift(body!, i) - slid}px ${off - sunk(i)}px` })));
        }
        for (const bubble of Array.from(copy.querySelectorAll(BUBBLE))) {
          inside.push(along(bubble, (i) => ({ translate: `${column(i) - ghost.wide}px 0` })));
        }
      }
      pinned = new Set();
      pin();
      for (const motion of old) motion.cancel();
    };

    let placed = drawn.inset;
    /** 대화의 왼쪽 끝과 폭이 `inside`의 움직임에서 벗어난 만큼. `ms` 동안 `from`에서 `to`로 간다. */
    let slack = { from: { x: 0, w: 0 }, to: { x: 0, w: 0 }, at: 0, ms: 0 };
    let drifts: Motion[] = [];
    /**
     * 달라진 배치를 따로 보정한다. 도는 움직임(`inside`)을 새로 짜면, 메인 스레드가 바쁠 때 안쪽만 처음 모습으로
     * 한 프레임 그려져 글자가 가로로 늘어나 보인다. `toLayout`이면 배치된 자리까지 데려간다.
     */
    const drift = (toLayout: boolean) => {
      if (!body || placed === null || drawn.inset === null) return;
      const old = drifts;
      const now = Date.now();
      const done = slack.ms > 0 ? ease(Math.min(1, (now - slack.at) / slack.ms)) : 1;
      const from = {
        x: slack.from.x + (slack.to.x - slack.from.x) * done,
        w: slack.from.w + (slack.to.w - slack.from.w) * done,
      };
      const wide = card?.offsetWidth ?? 0;
      const ended = known ? to.w - goal.gap - goal.inset : drawn.wide;
      const target = toLayout ? { x: placed - goal.inset, w: wide - ended } : { x: 0, w: 0 };
      const ms = Math.max(MOVE_MS - elapsed(), LATE_MS);
      slack = { from, to: target, at: now, ms };
      const moved = placed - drawn.inset;
      const x = (e: number) => from.x + (target.x - from.x) * e - moved;
      const w = (e: number) => drawn.wide + from.w + (target.w - from.w) * e;
      const slide = (node: El, frame: (e: number) => Frame) => drifts.push(play(node, CURVE.map(frame), { duration: ms, fill: "both" }));
      drifts = [];
      for (const part of Array.from(body.children)) slide(part, (e) => ({ transform: `translateX(${x(e)}px)` }));
      for (const node of [...live(body, EDGES), ...(ghost?.el ? [ghost.el] : [])]) slide(node, (e) => ({ transform: `translateX(${-x(e)}px)` }));
      if (card && wide > 1) {
        slide(card, (e) => ({ scale: `${w(e) / wide} 1` }));
        for (const line of Array.from(card.children)) {
          slide(line, (e) => ({ scale: `${wide / w(e)} 1` }));
          const end = line.children.length > 1 ? line.children[line.children.length - 1] : null;
          if (end) slide(end, (e) => ({ transform: `translateX(${w(e) - wide}px)` }));
        }
      }
      for (const motion of old) motion.cancel();
    };
    const measure = () => {
      const chat = place(el.querySelector(COMPOSER));
      return chat && chat.rect.x - to.x;
    };
    const onLayout = () => {
      const next = measure();
      if (next === null || placed === null || Math.abs(next - placed) < 1) return;
      placed = next;
      drift(!known);
    };
    follow.push(onLayout);

    // 턴 목록은 여백보다 늦게 붙는다.
    const added = new web!.MutationObserver(() => {
      if (!body || live(body, EDGES).every((node) => pinned.has(node))) return;
      pin();
      if (drifts.length > 0) drift(!known);
    });
    if (body) added.observe(body, { childList: true, subtree: true });

    const free = () => {
      for (const child of held) child.removeAttribute(HOLD);
      held = [];
    };
    const timers: number[] = [];
    const line = card && to.w < was.w ? card.children[0] : null;
    if (card && line && ghost) {
      const release = () => line.removeAttribute(HOLD);
      vars.set(line, "--my-hold", `${line.offsetWidth + ghost.wide - card.offsetWidth}px`);
      line.setAttribute(HOLD, "");
      timers.push(web!.setTimeout(release, PROMPT_MS + delay));
      clear.push(release);
    }
    if (held.length > 0) {
      for (const child of held) {
        vars.set(child, "--my-hold", `${was.w}px`);
        child.setAttribute(HOLD, "");
      }
      timers.push(
        web!.setTimeout(() => {
          free();
          // 붙들고 있는 동안 잰 값이 다음 움직임의 시작점으로 남지 않게 한다.
          if (last) last = snapshot();
          arrange();
        }, HOLD_MS + delay),
      );
    }
    arrange();
    // 막대를 옛 자리에 붙들었다가, 대화의 높이와 스크롤 자리가 다 정해지면 거기까지 한 번에 데려간다.
    const grab = body && grabOf(body);
    if (grab) {
      const chat = live(body, CHAT_SCROLL).find((node) => node.offsetHeight > 0);
      const fresh = pressed && Date.now() - pressed.at < PRESS_MS ? pressed.grabs.get(grab) : undefined;
      const old = (fresh ?? grabTop(grab)) - layout(grab).y;
      let held = along(grab, (i) => ({ transform: `translateY(${old - sunk(i)}px)` }));
      const settle = (from: number, again: number) => {
        // Paseo가 적는 자리는 한두 프레임 늦으므로 스크롤 자리에서 바로 구한다.
        const range = chat ? chat.scrollHeight - chat.offsetHeight : 0;
        const room = (grab.parentElement?.offsetHeight ?? 0) - grab.offsetHeight;
        const target = chat && range > 0 && again > 0 ? (Math.min(chat.scrollTop, range) / range) * room : grabShift(grab);
        const prior = held;
        held = play(grab, CURVE.map((e) => ({ transform: `translateY(${from + (target - from) * e}px)` })), { duration: GRAB_MS, fill: "both" });
        prior.cancel();
        held.finished.then(
          () => (again > 0 && Math.abs(grabShift(grab) - target) >= 1 ? settle(target, again - 1) : held.cancel()),
          () => {},
        );
      };
      const wait = (was: string, tries: number) => {
        const next = chat ? `${chat.scrollHeight} ${chat.scrollTop}` : "";
        if (next !== was && tries > 0) {
          timers.push(web!.setTimeout(() => wait(next, tries - 1), GRAB_CHECK_MS));
          return;
        }
        settle(old - sunk(Math.round(Math.min(1, elapsed() / MOVE_MS) * STEPS)), 2);
      };
      timers.push(web!.setTimeout(() => wait("?", 5), GRAB_WAIT_MS + delay));
    }
    const finish = () => {
      const left = Math.max(MOVE_MS - elapsed(), slack.at + slack.ms - Date.now());
      if (left > 1) {
        timers.push(web!.setTimeout(finish, left + 1));
        return;
      }
      // 알던 여백과 다르게 놓였으면 그 자리까지 마저 옮긴다.
      if (known && placed !== null && Math.abs(placed - goal.inset - slack.to.x) >= 1) {
        drift(true);
        finish();
        return;
      }
      for (const motion of [...inside, ...drifts, ...faded.values()]) motion.cancel();
      ghost?.close();
      card?.removeAttribute(CHAT_CARD);
      added.disconnect();
      follow = follow.filter((task) => task !== onLayout);
      if (pane.chat && placed !== null) {
        const byWidth = settled.get(pane.chat) ?? new Map<number, Gutter>();
        const chat = place(pane.chat)?.rect;
        const gutter = { inset: placed, gap: chat ? to.x + to.w - chat.x - chat.w : pane.gap, outline: live(el, OUTLINE).length > 0 };
        byWidth.set(width, gutter);
        if (before.outline) outlined.set(width, gutter);
        settled.set(pane.chat, byWidth);
      }
    };
    timers.push(web!.setTimeout(finish, MOVE_MS + WAIT_MS + delay));
    clear.push(() => {
      for (const timer of timers) web!.clearTimeout(timer);
      added.disconnect();
      free();
    });
  }

  /**
   * 폭이 바뀌기 전의 대화를 사본으로 세워 흐리고, 새 대화는 그 밑에서 나타나게 한다.
   * `raised`는 대화 상자의 위쪽 끝이 옛 자리에서 올라간 거리다. 사본의 글은 그만큼 내려 제자리에 둔다.
   */
  function ghostOf(body: El, wide: number, delay: number, raised: number): { el: El | null; inset: number; wide: number; close(): void } | null {
    const scroll = live(body, CHAT_SCROLL).find((el) => el.offsetHeight > 0);
    const parent = scroll?.parentElement;
    if (!scroll || !parent) return null;
    const open: El[] = [];
    const close = () => {
      for (const box of open.splice(0)) box.removeAttribute(CHAT_OPEN);
    };
    clear.push(close);
    for (let el: El | null = parent; el && el !== body; el = el.parentElement) {
      if (web!.getComputedStyle(el).overflowX === "visible") continue;
      el.setAttribute(CHAT_OPEN, "");
      open.push(el);
    }
    // 배치는 이미 새 폭이다. 잠깐 옛 폭으로 되돌려 그때의 모습을 잰다. 화면에는 그려지지 않는다.
    const now = scroll.scrollTop;
    const atEnd = scroll.scrollHeight - scroll.offsetHeight - now < 2;
    const fresh = place(body.querySelector(COMPOSER))?.rect.w;
    vars.set(body, "--my-hold", `${wide}px`);
    body.setAttribute(HOLD, "");
    const chat = place(body.querySelector(COMPOSER));
    const inset = chat ? chat.rect.x - layout(body).x : 0;
    const width = chat?.rect.w ?? wide;
    // 대화의 폭이 그대로면 줄도 그대로다. 글을 바꿔 끼우지 않고 그대로 옮긴다.
    if (fresh !== undefined && Math.abs(fresh - width) < 1) {
      body.removeAttribute(HOLD);
      if (scroll.scrollTop !== now) scroll.scrollTop = now;
      return { el: null, inset, wide: width, close };
    }
    const end = scroll.scrollHeight - scroll.offsetHeight;
    const old = pressed && Date.now() - pressed.at < PRESS_MS ? pressed.tops.get(scroll) : undefined;
    const was = atEnd ? end : Math.min((old ?? scroll.scrollTop) - raised, end);
    const el = copyChat(() => document.createElement("div"), scroll, parent, live(body, OUTLINE)[0] ?? null, was - scroll.scrollTop);
    body.removeAttribute(HOLD);
    if (scroll.scrollTop !== now) scroll.scrollTop = now;
    const done = () => el.remove();
    clear.push(done);
    play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: OLD_TEXT_MS, delay: delay + OLD_TEXT_DELAY_MS, fill: "both" }).finished.then(done, done);
    play(scroll, [{ opacity: 0 }, { opacity: 1 }], { duration: NEW_TEXT_MS, delay: delay + NEW_TEXT_DELAY_MS, easing: "ease-out", fill: "backwards" });
    return { el, inset, wide: width, close };
  }

  /** 제목은 왼쪽 끝을, 오른쪽 단추들은 오른쪽 끝을 따라간다. */
  function moveHeader(header: El, left: number, right: number, delay: number) {
    const items = Array.from(header.querySelector('[data-testid="screen-header-row"]')?.children ?? []);
    items.forEach((item, index) => {
      const shift = index > 0 && index === items.length - 1 ? right : left;
      if (Math.abs(shift) < 1) return;
      play(item, CURVE.map((e) => ({ translate: `${shift * (1 - e)}px 0` })), { duration: MOVE_MS, delay, fill: "backwards" });
    });
  }

  function slideSide(side: Placed | null, was: number) {
    if (!side || Math.abs(side.rect.w - was) < 1) return;
    const slot = side.el.closest(SLOT);
    for (const el of [slot, ...Array.from(side.el.children)]) if (el) vars.set(el, "--my-slide-to", `${side.rect.w}px`);
    setSliding(slot);
    // 폭을 바꾸면 메인 스레드에서 그려져, GPU로 움직이는 칸과 박자가 어긋난다. 판을 옆으로 밀고
    // 안쪽은 거꾸로 밀어 제자리에 둔다. 칸과 같은 값에서 움직여야 둘 사이의 틈이 그대로다.
    const wide = Math.max(was, side.rect.w);
    vars.set(side.el, "--my-slide", `${wide}px`);
    const at = CURVE.map((e) => was + (side.rect.w - was) * e - wide);
    const motion = play(side.el, at.map((x) => ({ translate: `${x}px 0` })), { duration: MOVE_MS });
    const done = () => setSliding(null);
    motion.finished.then(done, () => {});
    const [inner, ...others] = Array.from(side.el.children);
    // 가로로 조금 다른 만큼은 함께 미끄러뜨린다. 닫혀 있던 것을 열 때는 옛 자리가 없다.
    const shift = was < 1 ? 0 : side.rect.w > was ? -RAIL_SHIFT : RAIL_SHIFT;
    const hold = (el: El, from: number) =>
      play(el, at.map((x, i) => ({ translate: `${from * (1 - (CURVE[i] ?? 1)) - x}px 0` })), { duration: MOVE_MS });
    if (inner) hold(inner, shift);
    for (const el of others) hold(el, 0);
    if (was < 1) {
      if (inner) play(inner, [{ opacity: 0 }, { opacity: 1 }], { duration: MOVE_MS, easing: "ease-out" });
      return;
    }
    // 위아래 단추는 막대와 펼친 사이드바에서 높이가 같다. 자리가 바뀌는 것만 서서히 보인다.
    // 접을 때는 밀려나는 사본(`rail-ghost.ts`)이 흐려진 다음에 나타나, 두 아이콘이 겹쳐 보이지 않게 한다.
    const frames: Frame[] = [{ opacity: 0 }, { opacity: 1 }];
    if (side.rect.w < was) frames.splice(1, 0, { opacity: 0, offset: 0.35 });
    for (const el of Array.from(side.el.querySelectorAll(CHANGING))) {
      play(el, frames, { duration: MOVE_MS, easing: "ease-out" });
    }
  }

  /**
   * 제목 줄의 바탕과 둥근 구멍. 왼쪽 끝은 사이드바를, 오른쪽 끝은 탐색기를 따라가게 늘인다.
   * `drop`은 제목 줄이 생기거나 높아지면서 작업 영역이 내려간 만큼이다. 바탕은 그만큼 낮은 데서 자라난다.
   * 구멍은 탐색기가 있으면 작업 영역 안쪽의 상자에 그려지므로 칸에서 거슬러 올라가며 찾는다.
   */
  function moveFrame({ canvas, panes }: Snapshot, left: number, right: number, drop: number) {
    const boxes: El[] = [];
    for (let el = [...panes.values()][0]?.el.parentElement; el && el !== canvas.el; el = el.parentElement) boxes.push(el);
    for (const el of [...boxes, canvas.el]) {
      for (const pseudoElement of ["::before", "::after"]) {
        const { content, width, height } = web!.getComputedStyle(el, pseudoElement);
        const wide = Number.parseFloat(width);
        const tall = Number.parseFloat(height);
        if (content === "none" || !(wide > 0)) continue;
        // 소수점 자리에서 맞닿은 두 면 사이로 배경이 비치지 않게, 바탕은 사이드바 밑으로 조금 넣는다.
        // 바탕은 탐색기 밑까지 깔려 있어 오른쪽 끝이 움직이지 않는다.
        const band = pseudoElement === "::before";
        play(
          el,
          CURVE.map((e) => {
            const start = left * (1 - e) - (band ? 2 : 0);
            const end = band ? 0 : right * (1 - e);
            const up = drop * (1 - e);
            const scale = `scale(${(wide + end - start) / wide}, ${(band ? tall - up : tall + up) / tall})`;
            return { transformOrigin: "0 0", transform: `translate(${start}px, ${band ? 0 : -up}px) ${scale}` };
          }),
          { duration: MOVE_MS, pseudoElement },
        );
      }
    }
  }

  /** 한 줄 제목이 두 줄로 바뀌면 그 바탕이 바로 없어져 배경이 드러난다. 본문의 위쪽 끝을 따라 위로 빠지게 한다. */
  function leaveBand({ canvas, explorer }: Snapshot, left: number, right: number, rise: number, roof: number) {
    const band = document.createElement("div");
    const side = explorer?.rect.w ?? 0;
    const wide = canvas.rect.w - side;
    band.setAttribute(BAND, "");
    band.style.cssText = `--my-band: ${rise}px; --my-band-right: ${side}px; --my-band-top: ${roof}px;`;
    // 맨 앞에 넣으면 뒤따르는 형제, 곧 작업 영역 전체의 스타일을 다시 계산한다. 끝에 넣고 순서는 z-index로 정한다.
    canvas.el.append(band);
    const motion = play(
      band,
      CURVE.map((e) => {
        const start = left * (1 - e);
        const scale = (wide + right * (1 - e) - start) / wide;
        return { transformOrigin: "0 0", transform: `translate(${start}px, ${-rise * e}px) scaleX(${scale})` };
      }),
      { duration: MOVE_MS, fill: "forwards" },
    );
    const done = () => band.remove();
    clear.push(done);
    motion.finished.then(done, done);
  }

  /** 탐색기는 닫는 순간 화면에서 빠진다. 사본을 같은 자리에 세워 본문과 같은 박자로 밀어낸다. */
  function leaveExplorer({ el, rect }: Placed, canvas: Placed, band: boolean) {
    const ghost = el.cloneNode(true);
    const copies = Array.from(ghost.querySelectorAll("*"));
    const scrolls = Array.from(el.querySelectorAll("*")).flatMap((node, i) => {
      const top = scrolled.get(node);
      const copy = copies[i];
      return top && copy ? [{ copy, top }] : [];
    });
    for (const heavy of Array.from(ghost.querySelectorAll(HEAVY))) heavy.remove();
    // 이름을 남기면 탐색기가 아직 열린 것으로 보고 배치 규칙이 걸린다.
    ghost.removeAttribute("data-testid");
    for (const node of Array.from(ghost.querySelectorAll("[id]"))) node.removeAttribute("id");
    ghost.setAttribute(EXPLORER_GHOST, band ? "band" : "");
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    ghost.style.cssText = `position: absolute; right: 0; top: ${rect.y - canvas.rect.y}px; width: ${rect.w}px; height: ${rect.h}px;
      z-index: 3; overflow: hidden; pointer-events: none; clip-path: ${web!.getComputedStyle(el).clipPath};`;
    // 닫히면서 안쪽 폭이 0이 되어 있다.
    const inner = ghost.children[0];
    if (inner) inner.style.cssText = `width: ${rect.w}px;`;
    const tabs = Array.from(ghost.querySelector(TABS)?.children ?? []);
    if (tabs.length === tabWidths.length) {
      tabs.forEach((tab, i) => (tab.style.cssText = `flex: none; width: ${tabWidths[i]}px; min-width: 0; max-width: none;`));
    }
    // 터미널은 실제 캔버스를 잠깐 빌려 온다. 그 자리에는 빈 사본을 두었다가 되돌린다.
    const blanks = Array.from(ghost.querySelectorAll(TERMINAL_CANVAS));
    const lent = Array.from(el.querySelectorAll(TERMINAL_CANVAS)).flatMap((real, i) => {
      const blank = blanks[i];
      return blank ? [{ real, blank, spot: real.cloneNode(true) }] : [];
    });
    for (const { real, blank, spot } of lent) {
      real.replaceWith(spot);
      blank.replaceWith(real);
    }
    canvas.el.append(ghost);
    for (const { copy, top } of scrolls) copy.scrollTop = top;
    const motion = ghost.animate(
      CURVE.map((e) => ({ translate: `${rect.w * e}px 0` })),
      { duration: MOVE_MS, fill: "forwards" },
    );
    const done = () => {
      for (const { real, spot } of lent.splice(0)) if (spot.isConnected) spot.replaceWith(real);
      ghost.remove();
    };
    clear.push(done);
    motion.finished.then(done, done);
  }

  /** 닫힌 칸은 이미 화면에서 빠졌으므로 사본을 그 자리에 세워 줄어들게 한다. */
  function leaveGhost({ el, rect }: Placed) {
    const ghost = el.cloneNode(true);
    for (const heavy of Array.from(ghost.querySelectorAll(HEAVY))) {
      heavy.remove();
    }
    for (const node of [ghost, ...Array.from(ghost.querySelectorAll("[data-testid], [id]"))]) {
      node.removeAttribute("data-testid");
      node.removeAttribute("id");
    }
    ghost.setAttribute(GHOST, "");
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("inert", "");
    ghost.style.cssText = `position: fixed; left: ${rect.x}px; top: ${rect.y}px; width: ${rect.w}px; height: ${rect.h}px;
      margin: 0; overflow: hidden; pointer-events: none;`;
    document.body.append(ghost);
    const motion = ghost.animate(
      [
        { opacity: 1, transform: "scale(1)" },
        { opacity: 0, transform: "scale(0.85)" },
      ],
      { duration: EXIT_MS, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
    );
    const done = () => ghost.remove();
    motion.finished.then(done, done);
  }

  function animate(before: Snapshot, now: Snapshot, delay: number) {
    stop();
    setSliding(null);
    const known = [...now.panes.keys()].some((id) => before.panes.has(id));
    const steady = [...now.panes.keys()].join() === [...before.panes.keys()].join();
    for (const [id, pane] of now.panes) {
      const was = before.panes.get(id);
      if (was) {
        movePane(pane, was, delay, !before.header && now.header !== null, steady);
      } else if (known) {
        play(
          pane.el,
          [
            { opacity: 0, transform: "scale(0.85)" },
            { opacity: 1, transform: "scale(1)" },
          ],
          { duration: ENTER_MS, delay: ENTER_DELAY_MS, easing: "cubic-bezier(0.215, 0.61, 0.355, 1)", fill: "backwards" },
        );
      }
    }
    if (before.header && now.header) {
      const a = before.header.rect;
      const b = now.header.rect;
      moveHeader(now.header.el, a.x - b.x, a.x + a.w - b.x - b.w, delay);
    }
    // 경계선은 칸보다 먼저 새 자리에 가 있으므로 움직임이 끝난 뒤에 보인다.
    for (const handle of Array.from(now.canvas.el.querySelectorAll(HANDLES))) {
      play(handle, [{ opacity: 0 }, { opacity: 0 }], { duration: MOVE_MS + delay });
    }
    const left = before.canvas.rect.x - now.canvas.rect.x;
    const right = (now.explorer?.rect.w ?? 0) - (before.explorer?.rect.w ?? 0);
    if (Math.abs(left) >= 1) slideSide(now.side, before.side?.rect.w ?? 0);
    // 작업 영역이 좁아지면 Paseo는 한 줄 제목을 칸 안의 두 줄 제목으로 바꾸고, 본문이 그 자리까지 올라온다.
    const top = ({ panes }: Snapshot) => Math.min(...[...panes.values()].map(({ rect }) => rect.y));
    const drop = known ? top(now) - top(before) : 0;
    const roofed = now.roof !== ROOF.rim;
    const grown = known && roofed ? now.roof - before.roof : 0;
    if (Math.abs(left) >= 1 || Math.abs(right) >= 1 || grown !== 0) moveFrame(now, left, right, grown);
    if (!roofed && before.roof !== ROOF.rim && drop <= -1) leaveBand(now, left, right, -drop, before.roof);
    if (now.explorer && !before.explorer) {
      const { el, rect } = now.explorer;
      play(el, CURVE.map((e) => ({ translate: `${rect.w * (1 - e)}px 0` })), { duration: MOVE_MS });
    }
    if (before.explorer && !now.explorer) leaveExplorer(before.explorer, now.canvas, before.header !== null);
  }

  /**
   * 창이나 사이드바의 폭을 바꾸다가 제목 줄만 바뀐 때의 시작 모습. 폭은 이미 손을 따라왔으므로 위쪽 끝만 옛 자리에
   * 두고, 나머지는 새 자리로 맞춰 움직이지 않게 한다.
   */
  function retitled(before: Snapshot, now: Snapshot): Snapshot {
    const first = Math.min(...[...now.panes.values()].map(({ rect }) => rect.y));
    const upper = Math.min(...[...before.panes.values()].map(({ rect }) => rect.y));
    const raise = (rect: Rect, by: number): Rect => ({ ...rect, y: rect.y + by, h: rect.h - by });
    const panes = new Map(
      [...now.panes].map(([id, pane]) => {
        const by = pane.rect.y - first < 1 ? upper - first : 0;
        const was = before.panes.get(id)?.body;
        const body = by !== 0 && pane.body && was ? raise(pane.body, was.y - pane.body.y) : pane.body;
        return [id, { ...pane, rect: raise(pane.rect, by), body }];
      }),
    );
    return { ...now, header: before.header, roof: before.roof, panes };
  }

  let delay = 0;
  /** 사이드바나 칸이 움직이는 동안에는 제목 줄의 변화도 그 움직임에 들어 있다. */
  let busyUntil = 0;
  function refresh() {
    if (!enabled) return;
    const now = snapshot();
    watch(now);
    const before = last;
    last = now;
    const still = web!.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // 다른 워크스페이스로 넘어간 것은 배치가 바뀐 것이 아니다.
    if (!now || !before || before.canvas.el !== now.canvas.el || still) {
      from = null;
      return;
    }
    if (now.key !== before.key) {
      const closed = [...before.panes].filter(([id, { el }]) => !now.panes.has(id) && !el.isConnected);
      const stays = [...now.panes.keys()].some((id) => before.panes.has(id));
      delay = closed.length > 0 && stays ? AFTER_EXIT_MS : 0;
      if (stays) for (const [, pane] of closed) leaveGhost(pane);
      from = { shot: before, until: Date.now() + SETTLE_MS };
      busyUntil = Date.now() + delay + MOVE_MS;
      animate(before, now, delay);
    } else if (from && Date.now() < from.until && moved(before, now)) {
      animate(from.shot, now, delay);
    } else if (!now.header !== !before.header && Date.now() >= busyUntil) {
      animate(retitled(before, now), now, 0);
    } else for (const task of follow) task();
  }
  const moved = (a: Snapshot, b: Snapshot) =>
    !same(a.canvas.rect, b.canvas.rect) ||
    [...b.panes].some(([id, { rect }]) => {
      const was = a.panes.get(id);
      return !was || !same(was.rect, rect);
    });

  const observer = new web.ResizeObserver(refresh);
  function watch(now: Snapshot | null) {
    const targets: El[] = now
      ? [now.canvas, now.side, now.explorer, ...now.panes.values()]
          .map((item) => item?.el)
          .concat([...now.panes.values()].map(({ chat }) => chat ?? undefined))
          .filter((el) => el !== undefined)
      : [];
    if (targets.length === watched.size && targets.every((el) => watched.has(el))) return;
    observer.disconnect();
    watched = new Set(targets);
    for (const el of targets) observer.observe(el);
  }
  const reset = () => {
    document.removeEventListener("scroll", onScroll, true);
    for (const type of ["pointerdown", "keydown"]) document.removeEventListener(type, onPress, true);
    observer.disconnect();
    watched = new Set();
    stop();
    setSliding(null);
    last = null;
    from = null;
  };

  return {
    update(next) {
      if (enabled !== next) {
        enabled = next;
        if (enabled) {
          document.addEventListener("scroll", onScroll, true);
          for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, onPress, true);
        } else reset();
      }
      // 워크스페이스를 새로 열었을 때 지켜볼 곳을 찾는다.
      if (enabled && !last?.canvas.el.isConnected) refresh();
    },
    dispose() {
      reset();
      vars.dispose();
    },
  };
}
