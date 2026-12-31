import { Platform } from "react-native";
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
}
interface El {
  isConnected: boolean;
  offsetLeft: number;
  offsetTop: number;
  offsetWidth: number;
  offsetHeight: number;
  offsetParent: El | null;
  parentElement: El | null;
  children: ArrayLike<El>;
  style: { cssText: string };
  scrollTop: number;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  hasAttribute(name: string): boolean;
  querySelector(selector: string): El | null;
  querySelectorAll(selector: string): ArrayLike<El>;
  closest(selector: string): El | null;
  contains(node: El): boolean;
  cloneNode(deep: true): El;
  append(child: El): void;
  prepend(child: El): void;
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
    querySelector(selector: string): El | null;
    querySelectorAll(selector: string): ArrayLike<El>;
    createElement(tag: "div"): El;
    addEventListener(type: string, listener: (event: Input) => void, capture: true): void;
    removeEventListener(type: string, listener: (event: Input) => void, capture: true): void;
  };
  matchMedia(query: string): { matches: boolean };
  getComputedStyle(node: El, pseudoElement?: string): { content: string; width: string; height: string; clipPath: string };
  setTimeout(task: () => void, ms: number): number;
  clearTimeout(timer: number): void;
  ResizeObserver: new (callback: () => void) => Observer;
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
  /** 제목과 탭 줄을 뺀 안쪽(대화, 터미널)의 자리 */
  body: Rect | null;
}
interface Snapshot {
  /** 이 값이 달라질 때만 움직인다. 경계선을 끌거나 창 크기를 바꾸는 동안에는 손을 바로 따라가야 한다. */
  key: string;
  canvas: Placed;
  panes: Map<string, Pane>;
  header: Placed | null;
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
const COMPOSER = '[data-testid="message-input-root"]';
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
    ...["--my-slide", "--my-slide-to", "--my-hold"].map(
      (name) => `@property ${name} { syntax: "<length>"; inherits: false; initial-value: 0px; }`,
    ),
    // 자리는 이미 새 폭으로 잡아 두고, 사이드바의 판만 넓은 쪽 폭으로 두었다가 밀어 넣거나 뺀다.
    `${slide} [data-testid="leading-region-slot"] { z-index: 1; width: var(--my-slide-to) !important; flex: none; }`,
    `${panel} { width: var(--my-slide) !important; min-width: 0 !important; overflow: hidden; }`,
    `${panel} > div { width: var(--my-slide-to) !important; min-width: 0 !important; }`,
    `${slide} [data-testid="workspace-shell"] { clip-path: none; }`,
    `[${HOLD}] { width: var(--my-hold) !important; min-width: 0 !important; max-width: none !important; align-self: flex-start !important; }`,
    `${slide} [data-testid="dock-divider-right"], ${slide} [data-testid="left-sidebar-resize-handle"] { opacity: 0; }`,
    `[${GHOST}] { background: color-mix(in srgb, var(--my-surface0, transparent) 90%, transparent); border-radius: ${SHAPE.large}px; }`,
    `[${EXPLORER_GHOST}] { background: var(--colors-surface-sidebar) !important; }`,
    `[${EXPLORER_GHOST}="band"] [data-testid="workspace-tabs-row"] { border-bottom-color: transparent; }`,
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

function withoutHeader({ el, rect }: Placed): Pane {
  const children = Array.from(el.children);
  const index = children.findIndex(
    (child) => child.getAttribute("data-testid") === HEADER_ID || child.querySelector(HEADER),
  );
  const top = index < 0 ? 0 : (children[index + 1]?.offsetTop ?? 0);
  const chat = place(el.querySelector(COMPOSER));
  const body = place(children[children.length - 1])?.rect ?? null;
  return { el, top, body, inset: chat && chat.rect.x - rect.x, rect: { ...rect, y: rect.y + top, h: rect.h - top } };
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
  /** 탐색기 안의 스크롤 자리. 닫힌 뒤에는 0으로 읽혀서 미리 적어 둔다. */
  const scrolled = new WeakMap<El, number>();
  const onScroll = ({ target }: Input) => {
    if (last?.explorer?.el.contains(target)) scrolled.set(target, target.scrollTop);
  };
  /** 탐색기 탭의 폭. 닫히면 Paseo가 폭 0에 맞춰 다시 정하므로, 닫는 단추나 단축키를 누를 때 적어 둔다. */
  let tabWidths: number[] = [];
  const onPress = ({ key, ctrlKey, metaKey, altKey }: Input) => {
    if (!last?.explorer || (key && !ctrlKey && !metaKey && !altKey && key !== "Enter" && key !== " ")) return;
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
      side,
      explorer,
    };
  }

  const play = (el: El, frames: Frame[], timing: Timing) => {
    const motion = el.animate(frames, timing);
    motion.finished.catch(() => {});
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
  };

  /**
   * 판은 옛 자리에서 새 자리로 늘이고, 안쪽은 거꾸로 되돌려 글자가 찌그러지지 않게 한다.
   * `newTitle`이면 제목 줄이 방금 생긴 것이라, 제자리에 두지 않고 판의 위쪽 끝에 붙어 내려오게 한다.
   */
  function movePane(pane: Pane, { rect: was, inset: wasInset, body: wasBody }: Pane, delay: number, newTitle: boolean, hold: boolean) {
    const { el, rect: to, top, inset, body: toBody } = pane;
    if (same(was, to) || to.w < 2 || to.h < 2) return;
    const timing: Timing = { duration: MOVE_MS, delay, fill: "backwards" };
    const at = CURVE.map((e) => {
      const w = was.w + (to.w - was.w) * e;
      const h = was.h + (to.h - was.h) * e;
      return { e, x: (was.x - to.x) * (1 - e), y: (was.y - to.y) * (1 - e), w, sx: w / to.w, sy: h / to.h };
    });
    // 제목 줄은 칸과 따로 움직이므로 그 높이까지는 옆으로 넘쳐도 자르지 않는다.
    const clip = `polygon(-9999px -9999px, 9999px -9999px, 9999px ${top}px, 100% ${top}px, 100% 100%, 0 100%, 0 ${top}px, -9999px ${top}px)`;
    const outer = play(
      el,
      at.map(({ x, y, sx, sy }) => ({
        transformOrigin: `0 ${top}px`,
        transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})`,
        ...(top > 0 ? { overflow: "visible", clipPath: clip } : { overflow: "hidden" }),
      })),
      timing,
    );
    const children = Array.from(el.children);
    const body = children[children.length - 1];
    // 제목이 한 줄과 두 줄 사이에서 바뀌면 그 위의 높이도 달라진다. 안쪽이 칸의 위쪽 끝을 따라가면 대화가 뚝
    // 떨어졌다 올라오므로, 대화는 아래쪽 끝을, 나머지는 위쪽 끝을 옛 자리에서 이어지게 한다.
    const drop =
      !wasBody || !toBody ? null : inset === null ? wasBody.y - toBody.y : wasBody.y + wasBody.h - toBody.y - toBody.h;
    /** `shift`는 대화의 왼쪽 끝을 원래 자리에서 옮겨 둘 거리 */
    const counter = (child: El, shift: (step: (typeof at)[number]) => number) => {
      const title = top > 0 && child.offsetTop < top;
      return play(
        child,
        at.map((step) => {
          const { e, x, y, sx, sy } = step;
          const dx = title ? -x : shift(step);
          const slip = child === body && !title && drop !== null ? drop * (1 - e) - y : 0;
          const dy = title && !newTitle ? -y : slip;
          return {
            // 제목 아래로 들어간 만큼은 가린다.
            ...(slip < 0 ? { clipPath: `inset(${-slip}px -9999px -9999px)` } : { clipPath: "inset(0px -9999px -9999px)" }),
            transformOrigin: `${-child.offsetLeft}px ${top - child.offsetTop}px`,
            transform: `translate(${dx / sx}px, ${dy / sy}px) scale(${1 / sx}, ${1 / sy})`,
          };
        }),
        timing,
      );
    };
    // 폭이 바뀌면 대화의 줄도 다시 나뉘므로, 읽던 왼쪽 끝이 옛 자리에서 새 자리로 이어지게 한다.
    // 대화가 없으면 가운데를, 탭 줄과 터미널은 왼쪽을 붙든다.
    const centered = (child: El) => child === body && !child.querySelector(".xterm");
    if (!hold || to.w >= was.w - 1) {
      for (const child of children) {
        counter(child, ({ e, w }) => {
          if (!centered(child)) return 0;
          return inset === null || wasInset === null ? (w - to.w) / 2 : (wasInset - inset) * (1 - e);
        });
      }
      return;
    }
    // 좁아질 때 안쪽을 바로 새 폭으로 두면 칸이 줄어드는 동안 스크롤바와 대화가 오른쪽 끝에서 떨어져 보인다.
    // 칸이 거의 줄어들 때까지 옛 폭으로 두고 넘치는 만큼만 가린다.
    const held = children.filter((child) => !(top > 0 && child.offsetTop < top));
    for (const child of held) {
      vars.set(child, "--my-hold", `${was.w}px`);
      child.setAttribute(HOLD, "");
    }
    const first = children.map((child) => counter(child, () => 0));
    const free = () => {
      for (const child of held) child.removeAttribute(HOLD);
    };
    const timer = web!.setTimeout(() => {
      free();
      const now = ease(Math.min(1, Math.max(0, Number(outer.currentTime ?? 0) / MOVE_MS)));
      const chat = place(el.querySelector(COMPOSER));
      const newInset = chat && chat.rect.x - to.x;
      // 붙들고 있는 동안 잰 값이 다음 움직임의 시작점으로 남지 않게 한다.
      if (last) last = snapshot();
      children.forEach((child, i) => {
        first[i]?.cancel();
        const motion = counter(child, ({ e }) =>
          centered(child) && newInset !== null && wasInset !== null && now < 1
            ? (wasInset - newInset) * Math.min(1, (1 - e) / (1 - now))
            : 0,
        );
        motion.startTime = outer.startTime;
      });
    }, HOLD_MS + delay);
    clear.push(() => {
      web!.clearTimeout(timer);
      free();
    });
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
   * `drop`은 한 줄 제목이 새로 생기면서 작업 영역이 내려간 만큼이다. 바탕도 그만큼 위에서 내려온다.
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
            const scale = `scale(${(wide + end - start) / wide}, ${band ? 1 : (tall + up) / tall})`;
            return { transformOrigin: "0 0", transform: `translate(${start}px, ${-up}px) ${scale}` };
          }),
          { duration: MOVE_MS, pseudoElement },
        );
      }
    }
  }

  /** 한 줄 제목이 두 줄로 바뀌면 그 바탕이 바로 없어져 배경이 드러난다. 본문의 위쪽 끝을 따라 위로 빠지게 한다. */
  function leaveBand({ canvas, explorer }: Snapshot, left: number, right: number, rise: number) {
    const band = document.createElement("div");
    const side = explorer?.rect.w ?? 0;
    const wide = canvas.rect.w - side;
    band.setAttribute(BAND, "");
    band.style.cssText = `--my-band: ${rise}px; --my-band-right: ${side}px;`;
    canvas.el.prepend(band);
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
    canvas.el.prepend(ghost);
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
    if (Math.abs(left) >= 1 || Math.abs(right) >= 1) moveFrame(now, left, right, now.header && !before.header ? Math.max(0, drop) : 0);
    if (before.header && !now.header && drop <= -1) leaveBand(now, left, right, -drop);
    if (now.explorer && !before.explorer) {
      const { el, rect } = now.explorer;
      play(el, CURVE.map((e) => ({ translate: `${rect.w * (1 - e)}px 0` })), { duration: MOVE_MS });
    }
    if (before.explorer && !now.explorer) leaveExplorer(before.explorer, now.canvas, before.header !== null);
  }

  let delay = 0;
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
      animate(before, now, delay);
    } else if (from && Date.now() < from.until && moved(before, now)) {
      animate(from.shot, now, delay);
    }
  }
  const moved = (a: Snapshot, b: Snapshot) =>
    !same(a.canvas.rect, b.canvas.rect) ||
    [...b.panes].some(([id, { rect }]) => {
      const was = a.panes.get(id);
      return !was || !same(was.rect, rect);
    });

  const observer = new web.ResizeObserver(refresh);
  function watch(now: Snapshot | null) {
    const targets = now
      ? [now.canvas, now.side, now.explorer, ...now.panes.values()].flatMap((item) => (item ? [item.el] : []))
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
