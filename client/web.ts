import { failure } from "../shared/errors";
import { Platform } from "react-native";
import type { Colors, Look, Roles } from "../shared/contracts";
import { chatCss } from "./chat-css";
import { loaderCss } from "./loader-css";
import { createMarks } from "./marks";
import { materialCss, SHAPE } from "./material-css";
import { mediaCss } from "./media-css";
import { createSettingsModal, modalCss } from "./modal";
import { BAND, createMotion, motionCss, ROOF } from "./motion";
import { railGhostCss } from "./rail-ghost";
import { createRail } from "./rail";
import { RAIL_ATTRIBUTE, railCss } from "./rail-css";
import { railTipsCss } from "./rail-tips";
import { createRevealer, revealCss } from "./reveal";
import { createTouch, touchCss } from "./touch";
import { markUsageLimits, usageCss } from "./usage";

// 배경 사진과 타일 간격은 Paseo의 공식 API가 아니다. 데스크톱과 웹의 화면 구조(data-testid, 색 변수)에
// 기대므로, 구조가 바뀌면 규칙이 맞지 않아 꾸밈만 사라지고 색 테마는 남는다.

interface StyleElement {
  textContent: string | null;
  remove(): void;
}
interface MediaQuery {
  matches: boolean;
  addEventListener(type: "change", listener: () => void): void;
  removeEventListener(type: "change", listener: () => void): void;
}
interface WebGlobals {
  document: {
    documentElement: {
      setAttribute(name: string, value: string): void;
      removeAttribute(name: string): void;
      hasAttribute(name: string): boolean;
    };
    head: { append(node: StyleElement): void };
    createElement(tag: "style"): StyleElement;
  };
  getComputedStyle(node: unknown): { getPropertyValue(name: string): string };
  localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  matchMedia(query: string): MediaQuery;
  Image: new () => { src: string; decode(): Promise<void> };
  Blob: new (parts: Uint8Array[]) => object;
  URL: { createObjectURL(blob: object): string; revokeObjectURL(url: string): void };
}

const web = Platform.OS === "web" ? (globalThis as unknown as WebGlobals) : null;
const ATTRIBUTE = "data-material-you";
const CACHE_KEY = "material-you:look";
const GAP = 8;
const RADIUS = SHAPE.large;
/** 작업 영역 위쪽의 높이: 한 줄 제목, 칸 밖에 나온 두 줄 제목, 아래쪽과 오른쪽에도 두르는 테두리 */
const { title: TITLE, tall: TALL, rim: RIM } = ROOF;
/** 새 색이 화면에 칠해지기를 기다려 주는 시간. 이 안에는 꾸밈을 거두지 않는다. */
const SETTLE_MS = 1000;

export function readCache(): unknown {
  try {
    return JSON.parse(web?.localStorage.getItem(CACHE_KEY) ?? "null");
  } catch {
    return null;
  }
}

export function writeCache(look: Look): void {
  try {
    web?.localStorage.setItem(CACHE_KEY, JSON.stringify(look));
  } catch {
    // 저장하지 못하면 다음 시작 때 기본색이 잠깐 보일 뿐이다.
  }
}

interface PickedFile {
  arrayBuffer(): Promise<ArrayBuffer>;
}
interface FileInput {
  type: string;
  accept: string;
  multiple: boolean;
  files: ArrayLike<PickedFile> | null;
  addEventListener(type: "change" | "cancel", listener: () => void): void;
  click(): void;
}
interface Canvas {
  width: number;
  height: number;
  getContext(type: "2d"): { drawImage(image: unknown, x: number, y: number): void } | null;
  toBlob(done: (blob: PickedFile | null) => void, type: string, quality: number): void;
}
interface PickerGlobals {
  document: { createElement(tag: "input"): FileInput; createElement(tag: "canvas"): Canvas };
  createImageBitmap(file: PickedFile): Promise<{ width: number; height: number; close(): void }>;
}

export const canPickImages = web !== null;

/** 파일 고르기 창을 연다. 취소하면 빈 목록이 된다. 여러 장이 한꺼번에 메모리에 오르지 않도록 읽는 함수만 돌려준다. */
export function pickImages(): Promise<(() => Promise<Uint8Array>)[]> {
  if (!web) return Promise.resolve([]);
  const input = (web as unknown as PickerGlobals).document.createElement("input");
  input.type = "file";
  input.accept = "image/*";
  input.multiple = true;
  return new Promise((resolve) => {
    input.addEventListener("cancel", () => resolve([]));
    input.addEventListener("change", () =>
      resolve(Array.from(input.files ?? []).map((file) => () => readPicked(file))),
    );
    input.click();
  });
}

/** JPEG와 PNG는 원본 그대로, WebP 같은 다른 형식은 JPEG로 바꿔 돌려준다. */
async function readPicked(file: PickedFile): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const png = bytes[0] === 0x89 && bytes[1] === 0x50;
  if (jpeg || png) return bytes;
  const globals = web as unknown as PickerGlobals;
  const bitmap = await globals.createImageBitmap(file).catch(() => {
    throw failure("cannotOpen");
  });
  const canvas = globals.document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<PickedFile | null>((done) =>
    canvas.toBlob(done, "image/jpeg", 0.95),
  );
  if (!blob) throw failure("cannotConvert");
  return new Uint8Array(await blob.arrayBuffer());
}

interface Page {
  scrollTop: number;
  readonly offsetWidth: number;
  addEventListener(type: "scroll", listener: () => void): void;
  removeEventListener(type: "scroll", listener: () => void): void;
}
interface PageGlobals {
  document: { querySelectorAll(selector: string): ArrayLike<Page> };
  requestAnimationFrame(callback: () => void): number;
}
/** 화면이 새로 만들어진 것으로 보는 시간. 이보다 오래 떠나 있었으면 처음부터 보인다. */
const REMOUNT_MS = 1500;
const RESTORE_MS = 500;
let lastScroll = { top: 0, left: 0 };

/** 색이 바뀌면 Paseo가 플러그인 설정을 새로 만들어 맨 위로 돌아간다. 보던 자리를 기억했다가 되돌린다. */
export function keepPageScroll(): () => void {
  if (!web) return () => {};
  const { document, requestAnimationFrame } = globalThis as unknown as PageGlobals;
  const page = Array.from(document.querySelectorAll('[data-testid="plugin-page"]')).reverse().find((node) => node.offsetWidth > 0);
  if (!page) return () => {};
  let top = page.scrollTop;
  let goal = Date.now() - lastScroll.left < REMOUNT_MS ? lastScroll.top : 0;
  const until = Date.now() + RESTORE_MS;
  // 미리보기 그림이 늦게 들어오면 아직 끝까지 내려가지 않으므로 잠시 되풀이한다.
  const restore = () => {
    if (goal === 0) return;
    page.scrollTop = goal;
    if (page.scrollTop < goal - 1 && Date.now() < until) requestAnimationFrame(restore);
    else goal = 0;
  };
  const onScroll = () => {
    top = page.scrollTop;
  };
  page.addEventListener("scroll", onScroll);
  restore();
  return () => {
    page.removeEventListener("scroll", onScroll);
    lastScroll = { top: goal || top, left: Date.now() };
    goal = 0;
  };
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function systemPrefersDark(): boolean {
  return web ? web.matchMedia(DARK_QUERY).matches : true;
}

export function onSystemModeChange(listener: () => void): () => void {
  if (!web) return () => {};
  const query = web.matchMedia(DARK_QUERY);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export interface Backdrop {
  /** 사진을 미리 풀어 두어, 바꾸는 순간 빈 화면이 보이지 않게 한다. */
  prepare(bytes: Uint8Array): Promise<string>;
  /** `url`은 `prepare`가 돌려준 값이다. 쓰지 않게 된 사진은 알아서 정리한다. */
  update(look: Look, colors: Colors, roles: Roles, url: string | null): void;
  /** `apply`가 바꾸는 사진과 색을 원이 퍼지는 효과로 드러낸다. */
  change(apply: () => void): Promise<void>;
  /** 진행 중인 효과가 끝나기를 기다린다. */
  idle(): Promise<void>;
  /** `prepare`만 하고 쓰지 않을 사진을 버린다. */
  discard(url: string): void;
  dispose(): void;
}

export function createBackdrop(): Backdrop {
  if (!web) return { prepare: async () => "", update() {}, discard() {}, change: async (apply) => apply(), idle: async () => {}, dispose() {} };
  const { document, URL, Blob } = web;
  const root = document.documentElement;
  const style = document.createElement("style");
  document.head.append(style);
  let expected: Colors | null = null;
  let url: string | null = null;
  let holdUntil = 0;

  // 이 테마를 골랐을 때만 꾸민다. 앱이 선택된 테마를 알려 주지 않아 실제로 칠해진 색으로 판단한다.
  const matches = () => {
    const computed = web.getComputedStyle(root);
    const painted = (name: string) => computed.getPropertyValue(name).trim().toLowerCase();
    return (
      expected !== null &&
      painted("--colors-surface0") === expected.background.toLowerCase() &&
      painted("--colors-accent") === expected.accent.toLowerCase()
    );
  };
  const sync = () => {
    if (matches()) {
      if (!root.hasAttribute(ATTRIBUTE)) root.setAttribute(ATTRIBUTE, "");
    } else if (Date.now() >= holdUntil) root.removeAttribute(ATTRIBUTE);
  };
  const rail = createRail();
  const marks = createMarks(() => {
    markUsageLimits();
    rail.mark();
    modal.check();
  });
  const revealer = createRevealer();
  const motion = createMotion(RAIL_ATTRIBUTE);
  const modal = createSettingsModal(marks.version);
  const touch = createTouch(marks.version);
  let railWanted = false;
  const tick = () => {
    sync();
    marks.update(root.hasAttribute(ATTRIBUTE));
    // 요소는 그대로이고 숫자만 바뀐 때를 위해 다시 읽는다.
    if (root.hasAttribute(ATTRIBUTE)) markUsageLimits();
    rail.update(railWanted && root.hasAttribute(ATTRIBUTE));
    motion.update(root.hasAttribute(ATTRIBUTE));
    modal.update(root.hasAttribute(ATTRIBUTE));
    touch.update(root.hasAttribute(ATTRIBUTE));
  };
  const timer = setInterval(tick, 500);

  return {
    async prepare(bytes) {
      const next = URL.createObjectURL(new Blob([bytes]));
      const image = new web.Image();
      image.src = next;
      // 풀지 못해도 막지 않는다. 배경으로 쓸 때 브라우저가 다시 시도한다.
      await image.decode().catch(() => {});
      return next;
    },
    discard: (unused) => URL.revokeObjectURL(unused),
    idle: () => revealer.idle(),
    async change(apply) {
      if (!root.hasAttribute(ATTRIBUTE)) return apply();
      await revealer.run(async () => {
        apply();
        // 앱이 새 색을 칠할 때까지 기다린다. 전환 중에는 화면이 멈춰 있어 타이머로 확인한다.
        const limit = Date.now() + SETTLE_MS;
        while (!matches() && Date.now() < limit) await new Promise((done) => setTimeout(done, 10));
        tick();
      });
    },
    update(look, colors, roles, next) {
      if (expected && root.hasAttribute(ATTRIBUTE)) holdUntil = Date.now() + SETTLE_MS;
      expected = colors;
      if (url && next !== url) URL.revokeObjectURL(url);
      url = next;
      style.textContent = marks.compile(css(look, roles, url));
      railWanted = look.rail;
      tick();
    },
    dispose() {
      clearInterval(timer);
      marks.dispose();
      rail.dispose();
      revealer.dispose();
      motion.dispose();
      modal.dispose();
      touch.dispose();
      style.remove();
      root.removeAttribute(ATTRIBUTE);
      if (url) URL.revokeObjectURL(url);
    },
  };
}

function css(look: Look, roles: Roles, url: string | null): string {
  const on = `:root[${ATTRIBUTE}]`;
  const shell = `${on} [data-testid="wide-shell"]`;
  const pane = `${shell} [data-testid="split-group-child"] [data-testid^="workspace-pane-"]`;
  const sidebar = `${shell} [data-testid="agent-list-panel"]`;
  const explorer = `${shell} [data-testid="file-explorer-panel"]`;
  // 칸을 나누면 머리줄이 칸 밖으로 나온다. 칸 안의 머리줄은 칸의 색을 그대로 쓴다.
  const header = `${shell} [data-testid="workspace-shell"] [data-testid="composer-dock-header"]:not([data-testid^="workspace-pane-"] *)`;
  const canvas = `${shell} [data-testid="workspace-shell"]`;
  const hug = look.sidebar === "hug";
  // 사이드바와 제목 줄은 사진이 비치지 않게 불투명하다.
  const sidebarFace = "var(--colors-surface-sidebar)";
  const paneFace = `color-mix(in srgb, var(--my-surface0) ${url ? look.opacity : 100}%, transparent)`;
  // 사진이 있으면 그 틈이 칸을 나누고, 없으면 바탕과 밝기가 비슷해 얇은 선이 필요하다.
  const ring = (inset: string) => (url ? "" : `box-shadow: ${inset} 0 0 0 1px var(--colors-border);`);
  const rules: string[] = [
    revealCss,
    touchCss,
    materialCss(on, roles),
    `${on} { --my-surface0: var(--colors-surface0); }`,
    `${sidebar}, ${explorer} { background-color: ${sidebarFace} !important; }`,
    // 목록 위에 깔린 그늘은 구분선이 번진 것처럼 보인다.
    `${sidebar} [data-testid="sidebar-top-scrim"] { display: none !important; }`,
  ];
  if (url) {
    const inset = look.blur ? -2 * look.blur : 0;
    const shade = `rgba(0, 0, 0, ${look.dim / 100})`;
    const tint = (color: string) =>
      `background-color: color-mix(in srgb, var(${color}) ${look.opacity}%, transparent) !important;`;
    rules.push(
      `${shell} { position: relative; isolation: isolate; overflow: hidden; background: transparent !important; }`,
      `${shell}::before { content: ""; position: absolute; inset: ${inset}px; z-index: -1; pointer-events: none;
        background: linear-gradient(${shade}, ${shade}), url("${url}") center / cover no-repeat;
        ${look.blur ? `filter: blur(${look.blur}px);` : ""} }`,
      // 작업 화면을 감싼 판만 비운다. 설정 같은 다른 화면은 불투명하게 남는다.
      `${shell} :has([data-testid="workspace-shell"]), ${shell} [data-testid="workspace-shell"] { background-color: transparent !important; }`,
      `${pane} { --colors-surface0: transparent; ${tint("--my-surface0")} }`,
      ...newWorkspaceRules(),
    );
  } else if (look.tiles) {
    // 사진이 없으면 칸 사이로 사이드바와 같은 바탕이 보여야 칸이 떠 보인다.
    rules.push(`${canvas}, ${canvas} :has([data-testid="split-group-child"]) { background-color: ${sidebarFace} !important; }`);
  }
  // 경계를 끌 때 Paseo가 긋는 선은 제목 줄과 둥근 모서리를 가로지른다. 커서와 움직이는 칸으로 충분하므로 지운다.
  rules.push(
    ...["left-sidebar", "workspace-explorer-sidebar", "workspace-split"].map(
      (name) => `${shell} [data-testid="${name}-resize-handle-highlight"] { visibility: hidden; }`,
    ),
  );
  if (look.tiles) {
    rules.push(
      `${pane} { margin: ${GAP / 2}px; border-radius: ${RADIUS}px; overflow: hidden; ${ring("")} }`,
      // 간격이 칸을 나누므로 그 가운데의 구분선은 지운다. 끌어서 크기를 바꾸는 자리는 그대로 남는다.
      // 구분선의 1px은 당겨 없앤다. 가로로 나눴는지 세로로 나눴는지에 따라 한쪽 여백만 효과가 있다.
      `${shell} [data-testid="workspace-split-resize-handle"] { margin: -1px 0 0 -1px; background-color: transparent !important; }`,
      // 폭이 고정된 곳은 여백 대신 잘라내어 배치를 건드리지 않는다.
      `${sidebar}, ${explorer} { clip-path: inset(${GAP / 2}px round ${RADIUS}px); }`,
      // 제목 줄 아래의 틈도 다른 쪽처럼 양쪽이 반씩 낸다.
      `${header} { clip-path: inset(${GAP / 2}px ${GAP / 2}px 0 round ${RADIUS}px); margin-bottom: ${GAP / 2}px; }`,
    );
  }
  // 작업 영역의 맨 끝에 들어가지만(`motion.ts`의 leaveBand) 배경이므로 칸보다 뒤에 그린다.
  const margin = look.tiles ? GAP / 2 : 0;
  rules.push(`[${BAND}] { position: absolute; z-index: -1; pointer-events: none; inset: ${margin}px calc(var(--my-band-right) + ${margin}px) auto ${margin}px;
    height: var(--my-band); background: ${sidebarFace}; border-radius: ${look.tiles ? RADIUS : 0}px ${look.tiles ? RADIUS : 0}px 0 0; }`);
  if (hug) rules.push(...hugRules());
  else rules.push(`${canvas} [data-testid="composer-dock-header"] { background-color: ${sidebarFace} !important; }`);
  rules.push(usageCss(on), chatCss(on), loaderCss(on), mediaCss(on, roles));
  if (look.rail) rules.push(railCss(on), railTipsCss(on), railGhostCss);
  rules.push(motionCss(on), modalCss(on));
  return rules.join("\n");

  /** 새 워크스페이스 화면도 작업 영역처럼 배경 사진이 비치는 칸으로 그린다. */
  function newWorkspaceRules(): string[] {
    const title = '[data-testid="new-workspace-header"]';
    const screen = `${shell} :has(> ${title})`;
    const edge = look.tiles ? GAP / 2 : 0;
    const rim = hug ? RIM : 0;
    // 사이드바도 타일일 때는 창 가장자리와 사이드바 쪽의 여백 절반이 이미 있다.
    const side = hug ? 2 * edge : edge;
    const radius = look.tiles ? RADIUS : hug ? RADIUS + edge : 0;
    return [
      `${shell} :has(${title}) { background-color: transparent !important; }`,
      `${screen} { isolation: isolate; clip-path: inset(0 0 0 -1px); }`,
      `${shell} ${title} { background-color: ${sidebarFace} !important; }`,
      `${shell} ${title} [data-testid="screen-header-row"] { border-bottom-color: transparent; }`,
      `${screen} > ${title} + div { margin: ${2 * edge}px ${side}px ${side + rim}px; border-radius: ${radius}px; overflow: hidden; background-color: ${paneFace}; }`,
      // 설정 창이 떠 있는 동안 Paseo가 이 제목 줄에 접기 단추를 하나 더 그린다.
      `${shell} [aria-hidden="true"] ${title} [data-testid="menu-button"] { visibility: hidden; }`,
      hug ? `${screen}::after { ${holeFrame(0)} }` : "",
    ];
  }

  /** 작업 영역 둘레의 판. 구멍 하나를 뺀 나머지를 그림자로 칠하고, 이미 판이 있는 쪽(위와 사이드바)으로 번지는 것은 잘라낸다.
   * 제목 줄이 없으면 위쪽에도 `top`만큼의 테두리를 두른다.
   * 움직이는 동안 가로로 줄어들어도 창 끝이 비지 않게, 창 끝 쪽은 넉넉히 남긴다. 사이드바 쪽은 1px씩 겹친다.
   * 폭을 끌어 조절하면 경계가 소수점 자리에 놓여, 딱 맞추면 실선이 비친다. */
  function holeFrame(right: number, top: number = TITLE): string {
    // 곡선은 안쪽 칸의 모서리와 중심이 같아야 틈이 고르다.
    const curve = RADIUS + (look.tiles ? GAP : 0);
    return `content: ""; position: absolute; inset: ${top}px ${right}px ${RIM}px 0; pointer-events: none;
      clip-path: inset(${top === RIM ? -RIM : 0}px ${right > 0 ? -curve : -1}px ${-RIM}px -1px); border-radius: ${curve}px;
      box-shadow: 0 0 0 ${curve}px ${sidebarFace};`;
  }

  /** 두 사이드바와 제목 줄을 한 판으로 잇고, 작업 영역은 네 모서리가 둥근 구멍으로 남긴다. */
  function hugRules(): string[] {
    const edge = look.tiles ? GAP / 2 : 0;
    const tile = look.tiles ? RADIUS : 0;
    const curve = RADIUS + edge;
    const title = '[data-testid="composer-dock-header"]';
    const panel = '[data-testid="file-explorer-panel"]';
    const docked = `${canvas}:has(${panel})`;
    /** 탐색기가 열렸을 때 그 왼쪽에 남는 작업 영역 */
    const center = `${canvas} :has(+ * ${panel})`;
    const tallTitle = '[data-testid="compact-header-bar-groups"]';
    /** 칸을 나누거나 한 칸을 최대화하면 두 줄 제목이 칸 밖에 나온다. */
    const looseTitle = `${tallTitle}:not([data-testid^="workspace-pane-"] *)`;
    const narrow = `${canvas}:has(${tallTitle})`;
    const roofed = `${narrow}:has(${looseTitle})`;
    // 칸이 하나면 제목 줄이 칸 안에 있다. 그때는 칸의 판을 제목 줄 아래에서 시작하게 따로 그린다.
    const titledPane = `${pane}:has(${title})`;
    // 플러그인 화면과 예약처럼 작업 영역을 통째로 쓰는 화면. 설정은 따로 꾸민다.
    const settings = '[data-testid="settings-detail-pane"]';
    const page = `${shell} :has(> ${title} + div):not([data-testid="workspace-shell"] *, ${settings}, ${settings} *, [data-my-page], [data-my-page] *, [data-my-window] *, [data-my-archived] *)`;
    return [
      `${sidebar} { clip-path: none; }`,
      `${canvas} { isolation: isolate; clip-path: inset(0 0 0 -1px); padding: ${edge}px; }`,
      `${canvas}:has(${title}) { padding: 0 ${RIM + edge}px ${RIM + edge}px ${edge}px; }`,
      `${canvas}:has(${title})::before { content: ""; position: absolute; z-index: -1; inset: 0 0 auto -1px; height: ${TITLE}px; background: ${sidebarFace}; }`,
      `${canvas}:has(${title})::after { ${holeFrame(RIM)} }`,
      // 위로 빠지는 동안 아래쪽 그림자가 창 안으로 올라오지 않게 창 밖까지 늘려 둔다.
      `${canvas} > [${BAND}] { inset: var(--my-band-top) var(--my-band-right) ${-2 * (TALL + edge)}px 0; height: auto; background: none;
        border-radius: ${curve}px ${curve}px 0 0; box-shadow: 0 0 0 ${TALL + edge}px ${sidebarFace}; }`,
      `${canvas} ${title} { background-color: transparent !important; clip-path: none; }`,
      `${canvas} ${title} [data-testid="screen-header-row"] { border-bottom-color: transparent; }`,

      `${page} { background-color: ${sidebarFace} !important; }`,
      `${page} > ${title} { background-color: transparent !important; }`,
      `${page} > ${title} [data-testid="screen-header-row"] { border-bottom-color: transparent; }`,
      // 이 상자가 스크롤 상자일 수도 있어 overflow로 자르면 스크롤이 막힌다.
      `${page} > ${title} + div { margin: 0 ${RIM}px ${RIM}px 0; border-radius: ${curve}px; clip-path: inset(0 round ${curve}px); background-color: var(--colors-surface0); }`,

      // 작업 영역이 아주 좁으면 Paseo가 두 줄짜리 제목을 쓴다. 칸 밖에 나온 때는 그 아래를 칸 사이만큼 띄운다.
      `${canvas} :has(${looseTitle}):has(+ * [data-testid^="workspace-pane-"]) {
        margin: 0 ${edge}px ${edge}px; }`,

      `${titledPane} { isolation: isolate; margin-top: 0; background-color: transparent !important; box-shadow: none; border-radius: 0 0 ${tile}px ${tile}px; }`,
      `${titledPane} ${title} { margin-bottom: ${2 * edge}px; }`,
      `${titledPane}::before { content: ""; position: absolute; z-index: -1; pointer-events: none; inset: ${TITLE + 2 * edge}px 0 0;
        border-radius: ${tile}px; background: ${paneFace}; ${tile ? ring("inset") : ""} }`,

      // 탐색기의 탭 줄은 제목 줄과 같은 높이라, 그 부분은 비워 띠가 그대로 비치게 한다.
      `${docked}, ${docked}:has(${title}) { padding: 0; }`,
      `${docked}:has(${title})::after { content: none; }`,
      `${center} { padding: ${edge}px; }`,
      `${docked}:has(${title}) :has(+ * ${panel}) { padding: 0 ${edge}px ${RIM + edge}px; }`,
      `${docked}:has(${title}) :has(+ * ${panel})::after { ${holeFrame(0)} }`,
      // 좁아서 제목이 칸 안의 두 줄로 바뀌면 위쪽 띠가 없다. 그때는 위에도 아래와 같은 테두리를 둘러 네 모서리를 지킨다.
      `${narrow} { padding: ${RIM + edge}px ${RIM + edge}px ${RIM + edge}px ${edge}px; }`,
      `${narrow}::after { ${holeFrame(RIM, RIM)} }`,
      `${narrow}:has(${panel}) { padding: 0; }`,
      `${narrow}:has(${panel})::after { content: none; }`,
      `${narrow}:has(${panel}) :has(+ * ${panel}) { padding: ${RIM + edge}px ${edge}px; }`,
      `${narrow}:has(${panel}) :has(+ * ${panel})::after { ${holeFrame(0, RIM)} }`,
      // 칸 밖에 나온 두 줄 제목은 한 줄 제목처럼 사이드바와 이어진 띠 위에 놓는다.
      `${roofed} { padding: 0 ${RIM + edge}px ${RIM + edge}px ${edge}px; }`,
      `${roofed}::before { content: ""; position: absolute; z-index: -1; inset: 0 0 auto -1px; height: ${TALL}px; background: ${sidebarFace}; }`,
      `${roofed}::after { ${holeFrame(RIM, TALL)} }`,
      `${roofed}:has(${panel}) { padding: 0; }`,
      `${roofed}:has(${panel})::after { content: none; }`,
      `${roofed}:has(${panel}) :has(+ * ${panel}) { padding: 0 ${edge}px ${RIM + edge}px; }`,
      `${roofed}:has(${panel}) :has(+ * ${panel})::after { ${holeFrame(0, TALL)} }`,
      `${explorer} { clip-path: none; background: ${sidebarFace} !important; }`,
      `${canvas}:has(${title}) ${panel} { background: linear-gradient(transparent ${TITLE}px, ${sidebarFace} ${TITLE}px) !important; }`,
      `${canvas}:has(${title}) ${panel} [data-testid="workspace-explorer-sidebar"] > :first-child [data-testid="workspace-tabs-row"] { border-bottom-color: transparent; }`,
      `${shell} [data-testid="dock-divider-right"], ${canvas} [data-testid="dock-divider-left"] { opacity: 0; }`,
    ];
  }
}
