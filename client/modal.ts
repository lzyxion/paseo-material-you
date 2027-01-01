import { Platform } from "react-native";
import { ENTER, LEVEL3, SCRIM, SHAPE } from "./material-css";
import { ARCHIVED, ARCHIVED_BASE, archivedCss, createModalArchived } from "./modal-archived";
import { BEHIND_PAGE, createModalPages, OPENED, PAGE, PAST, pagesBaseCss, pagesCss, ROOMY } from "./modal-pages";
import { BASE, createModalSurfaces, STACKED, SURFACE } from "./modal-surfaces";
import { BACKDROP, createModalWindows, PENDING, WINDOW, windowsCss } from "./modal-windows";
import { createVars } from "./vars";

// Paseo는 설정을 열 때 작업 화면을 없애지 않고 숨겨 둔다. 그 화면을 다시 보이게 하고 설정을 가운데 창으로 줄인다.
// 여닫는 순간 전체화면이 비치지 않도록, 열렸는지는 CSS가 화면 구조로 직접 알아낸다.

interface Node {
  readonly offsetWidth: number;
  readonly offsetHeight: number;
  readonly innerText: string;
  readonly style: {
    removeProperty(name: string): string;
    getPropertyValue(name: string): string;
    getPropertyPriority(name: string): string;
  };
  readonly isConnected: boolean;
  readonly parentElement: Node | null;
  querySelector(selector: string): Node | null;
  querySelectorAll(selector: string): ArrayLike<Node>;
  getAttribute(name: string): string | null;
  matches(selector: string): boolean;
  contains(node: Node | null): boolean;
  hasAttribute(name: string): boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  click(): void;
  blur(): void;
}
interface ModalGlobals {
  readonly location: { readonly pathname: string };
  requestAnimationFrame(callback: () => void): number;
  MutationObserver: new (listener: (changes: { target: Node }[]) => void) => {
    observe(node: Node, options: { attributes: true; attributeFilter: string[]; subtree: true }): void;
    disconnect(): void;
  };
  document: {
    readonly activeElement: Node | null;
    querySelector(selector: string): Node | null;
    querySelectorAll(selector: string): ArrayLike<Node>;
    addEventListener(type: "click" | "keydown", listener: (event: ModalEvent) => void, capture: true): void;
    removeEventListener(type: "click" | "keydown", listener: (event: ModalEvent) => void, capture: true): void;
  };
}
interface ModalEvent {
  readonly target: Node;
  readonly key?: string;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
  preventDefault(): void;
  stopPropagation(): void;
}

const web = Platform.OS === "web" ? (globalThis as unknown as ModalGlobals) : null;
/** 설정을 열기 직전에 보이던 것. 함께 숨겨진 다른 작업공간과 구별한다. */
const LIVE = "data-my-live";
/** 설정을 열기 직전 입력창에 보이던 글. 비어 있었으면 안내 문구를 따로 적는다. */
const DRAFT = "data-my-draft";
const HINT = "data-my-hint";
const COMPOSER = '[data-testid="message-input-root"]';
/** 설정을 여는 동작 뒤에 대화가 얼기까지 기다리는 시간 */
const WATCH_MS = 1500;
const RETRY_MS = 50;
const SHELL = '[data-testid="wide-shell"]';
const HIDDEN = '[aria-hidden="true"][style*="display: none"]';
const SETTINGS = '[data-testid="settings-sidebar"]';
const SHOWN = `div:not([style*="display: none"])`;
/** 데스크톱 앱에서 창을 끄는 자리 */
const DRAG = "data-window-drag-region";
const HEADER_PAD = 12;
const CLOSE = '[data-testid="settings-back-to-workspace"], [data-testid="plugin-surface-close"]';
const PRIOR = `${HIDDEN}:not([${PAST}], [${WINDOW}])`;
/**
 * 설정이나 플러그인 화면 바로 뒤에 숨겨진 화면. 세부 설정은 설정 위에, 플러그인의 탭은 앞 탭 위에 쌓이므로
 * 같은 종류의 숨은 화면은 뺀다. 플러그인은 사이드바에서 열고, 설정과 달리 작업 영역만 숨는다.
 */
const BEHINDS = [
  ...[SETTINGS, SURFACE].map((screen) => `${PRIOR}:not(:has(${SETTINGS}))${screen === SURFACE ? `:not(:has(${SURFACE}))` : ""}:has(+ ${SHOWN} ${screen})`),
  `[${BEHIND_PAGE}]`, `[${BACKDROP}]`, `[${BASE}]`,
];
const BEHIND = `${SHELL} :is(${BEHINDS.join(", ")}, [${ARCHIVED_BASE}])`;
const MODALS = [`${HIDDEN} + ${SHOWN}:has(${SETTINGS}, ${SURFACE})`, `[${PAGE}]`, `[${WINDOW}]`, `[${STACKED}]`, `[${PENDING}]`];
const MODAL = `${SHELL} :is(${MODALS.join(", ")})`;
/**
 * 규칙이 겨누는 요소를 `:is()`로 묶으면 브라우저가 화면의 모든 요소에 그 규칙을 대 본다.
 * 하나씩 풀어 쓰면 그 속성을 가진 요소만 본다.
 */
const each = (before: string, screens: string[], after = "") => screens.map((screen) => `${before} ${SHELL} ${screen}${after}`).join(", ");
/** 떠 있는 메뉴나 대화창. Esc는 이것부터 닫는다. */
const OVERLAY = '[role="dialog"], [data-menu-surface]';
/** 숨겨질 때 저마다 따로 숨는 것: 작업공간 화면과 왼쪽 사이드바 */
const SLOT = `${SHELL} [data-testid="leading-region-slot"]`;
const DECK = '[data-testid^="workspace-deck-entry-"]';
const PARTS = `${SHELL} ${DECK}, ${SLOT}`;
const PANEL = `${SLOT} [data-testid="agent-list-panel"]`;

/** 지금 폭을 기억할 것들. 사이드바를 감싼 상자를 `:has()`로 찾으면 그것만으로 2ms가 넘어 거슬러 올라가며 찾는다. */
function partsOf(document: ModalGlobals["document"]): Node[] {
  const parts = new Set(Array.from(document.querySelectorAll(PARTS)));
  for (const panel of Array.from(document.querySelectorAll(PANEL))) {
    for (let up = panel.parentElement; up && !parts.has(up); up = up.parentElement) parts.add(up);
  }
  return Array.from(parts);
}

/** 같은 값이면 쓰지 않는다. 다시 쓰기만 해도 브라우저가 스타일을 다시 계산한다. */
const mark = (node: Node, name: string) => {
  if (!node.hasAttribute(name)) node.setAttribute(name, "");
};

/** CSS의 `content`에 넣을 수 있게 줄바꿈과 따옴표를 바꾼다. */
const cssString = (text: string) => `"${text.replace(/["\\]/g, "\\$&").replace(/\r?\n/g, "\\a ")}"`;

export function modalCss(on: string): string {
  // `:has` 안에는 `:has`를 쓸 수 없어 설정 메뉴까지 바로 내려간다. 조건을 하나로 묶어야 창 안에서
  // 옮겨 다니는 동안 표시가 그대로여서, 뒤의 화면을 다시 계산하지 않는다.
  const settings = `${on}:has(${SHELL} ${HIDDEN} + ${SHOWN} ${SETTINGS}, [${BEHIND_PAGE}], [${PENDING}])`;
  const open = `${on}:has(${SHELL} ${HIDDEN} + ${SHOWN} ${SETTINGS}, ${SHELL} ${HIDDEN} + ${SHOWN} ${SURFACE}, [${BEHIND_PAGE}], [${BACKDROP}], [${ARCHIVED}])`;
  const surface = `${on} ${SHELL} ${HIDDEN} + ${SHOWN} :has(> ${SURFACE})`;
  const opening = `${on}:not([${OPENED}])`;
  // 창의 크기와 상관없이 쓰는 규칙
  const always = [
    archivedCss(on),
    // Paseo는 숨은 화면의 글 입력 부분을 비운다. 그 자리에 높이와 글을 채워 입력창이 줄어들지 않게 한다.
    `${open} ${COMPOSER}:is([${DRAFT}], [${HINT}]) div[style*="flex-direction: column"]:empty { height: var(--my-live-editor); overflow: hidden; font: 14px/19.6px var(--fontFamily-ui); white-space: pre-wrap; }`,
    `${open} ${COMPOSER}[${DRAFT}] div[style*="flex-direction: column"]:empty::before { content: var(--my-live-text); color: var(--colors-foreground); }`,
    `${open} ${COMPOSER}[${HINT}] div[style*="flex-direction: column"]:empty::before { content: var(--my-live-text); color: var(--colors-foreground-extra-muted); }`,
  ];
  const rules = [
    `${each(on, BEHINDS)} { display: flex !important; }`,
    `${open} ${SHELL} [${LIVE}] { display: flex !important; }`,
    // 사이드바는 숨으면서 크기도 잃는다. 원래 폭을 지켜야 뒤의 터미널이 다시 맞춰지지 않는다.
    `${settings} ${SLOT}[${LIVE}], ${settings} ${SLOT} [${LIVE}] { flex: none !important; width: var(--my-live-width) !important; height: 100% !important; }`,
    `${each(on, BEHINDS, "::after")} { content: ""; position: fixed; inset: 0; z-index: 5; background: ${SCRIM}; }`,
    `${each(on, MODALS)} { position: fixed !important; inset: 0 !important; margin: auto; z-index: 20; box-sizing: border-box;
      width: min(1040px, calc(100vw - 96px)); height: min(720px, calc(100vh - 80px)); overflow: hidden;
      border: 0; border-radius: ${SHAPE.extraLarge}px; box-shadow: ${LEVEL3}; }`,
    `@media (prefers-reduced-motion: no-preference) {
      ${each(opening, MODALS, `:not([${STACKED}])`)} { animation: material-you-modal 300ms ${ENTER}; }
      ${each(opening, BEHINDS, "::after")} { animation: material-you-fade 180ms ease-out; } }`,
    // 창 안에서는 작업 영역을 감싸던 여백과 둥근 모서리가 필요 없다.
    // 여기에 `*`를 쓰면 안 된다. 앞에 `[style*=…]`가 있어, 어디서든 `style`이 바뀔 때마다 그 안쪽을 모두 다시 계산한다.
    `${surface}, ${surface} > ${SURFACE}, ${surface} > [data-testid="composer-dock-header"] { background-color: var(--colors-surface0) !important; }`,
    `${surface} > ${SURFACE} { margin: 0 !important; border-radius: 0 !important; }`,
    `${surface} > [data-testid="composer-dock-header"] { padding: 10px 10px 0 !important; }`,
    // 닫을 때는 이 단추를 대신 누른다. 바깥 누르기와 Esc로 닫으므로 보일 필요는 없다.
    `${surface} [data-testid="plugin-surface-close"] { display: none !important; }`,
    // 데스크톱 앱의 창 끄는 자리는 움직임이 끝나도 움직이던 때의 위치에 남아, 그 아래의 탭을 눌러도 창이 잡힌다.
    // 창 안과 그 뒤의 칸에서는 쓰지 않는다. 앱을 옮길 때는 맨 위 제목 줄을 잡으면 된다.
    `${each(on, MODALS)}, ${on} ${MODAL} [${DRAG}], ${on} ${BEHIND} [data-testid="split-group-child"] [${DRAG}]:not([data-testid="composer-dock-header"] *) { -webkit-app-region: no-drag !important; }`,
    // 데스크톱 앱은 머리글에 최소화와 닫기 단추의 자리를 비워 둔다. 창 안에서는 필요 없다.
    `${on} ${MODAL} [data-testid="screen-header-row"] { padding-left: ${HEADER_PAD}px !important; padding-right: ${HEADER_PAD}px !important; }`,
    pagesCss(on),
    windowsCss(on),
    `${on} [${PENDING}] { background-color: var(--md-settings) !important; }`,
  ];
  // 좁거나 낮은 창에서는 설정이 답답해지므로 원래대로 화면을 다 쓴다.
  // 폭은 잰 요소만 쓴다. 자식에게 물려주면 폭이 바뀔 때마다 대화 전체를 다시 계산한다.
  return `${pagesBaseCss}
    @property --my-live-width { syntax: "<length>"; inherits: false; initial-value: 0px; }
    @keyframes material-you-modal { from { opacity: 0; transform: translateY(24px) scale(0.96); } }
    ${always.join("\n")}
    @media ${ROOMY} { ${rules.join("\n")} }`;
}

export interface SettingsModal {
  update(enabled: boolean): void;
  /** 화면 구조가 바뀐 직후, 그려지기 전에 부른다. */
  check(): void;
  dispose(): void;
}

/** `version`은 화면 구조가 바뀔 때마다 커지는 수다(`marks.ts`). */
export function createSettingsModal(version: () => number): SettingsModal {
  if (!web) return { update() {}, check() {}, dispose() {} };
  const { document } = web;
  const pages = createModalPages();
  const windows = createModalWindows();
  const surfaces = createModalSurfaces();
  const archived = createModalArchived();
  const vars = createVars("data-my-live-vars");
  let enabled = false;

  /**
   * 설정이 닫혀 있는 동안 지금 보이는 것을 기억한다. 설정으로 넘어가는 도중에는 잠깐 모두 숨으므로,
   * 누르기 직전처럼 화면이 멈춰 있는 때(`settled`)에만 표시를 거둔다.
   */
  const remember = (settled: boolean) => {
    if (!enabled || document.querySelector(`${SHELL} ${SHOWN} :is(${SETTINGS}, ${SURFACE}), [${BEHIND_PAGE}], [${BACKDROP}], [${ARCHIVED}]`)) return;
    // 재고 쓰기를 번갈아 하면 그때마다 배치를 다시 계산하므로 먼저 모두 잰다.
    const parts = partsOf(document).map((part) => ({ part, width: part.offsetWidth }));
    if (!parts.some(({ width }) => width > 0)) return;
    for (const { part, width } of parts) {
      if (width > 0) {
        mark(part, LIVE);
        vars.set(part, "--my-live-width", `${width}px`);
      } else if (settled) part.removeAttribute(LIVE);
    }
    for (const composer of Array.from(document.querySelectorAll(`${SHELL} [${LIVE}] ${COMPOSER}`))) {
      const editor = composer.querySelector("[data-prompt-editor]");
      const height = `${editor?.offsetHeight ?? 0}px`;
      if (!editor || height === "0px") continue;
      // 문단마다 한 줄인 편집기라 줄바꿈이 두 번씩 읽힌다.
      const draft = editor.innerText.replace(/\n\n/g, "\n").trim();
      mark(composer, draft ? DRAFT : HINT);
      composer.removeAttribute(draft ? HINT : DRAFT);
      vars.set(composer, "--my-live-editor", height);
      vars.set(composer, "--my-live-text", cssString(draft || (editor.getAttribute("aria-placeholder") ?? "")));
    }
  };
  /** 뒤에 비치는 터미널이 초점을 쥐고 있으면 설정에서 친 글자가 그리로 들어간다. */
  const release = () => {
    // 설정이 화면에 없으면 뒤로 물러난 화면도 없다.
    if (!document.querySelector(`${SETTINGS}, ${SURFACE}, [${BEHIND_PAGE}], [${BACKDROP}], [${ARCHIVED}]`)) return;
    const behind = enabled ? document.querySelector(BEHIND) : null;
    if (behind?.contains(document.activeElement)) document.activeElement?.blur();
  };

  // Paseo는 작업 화면을 벗어나면 에이전트 대화를 얼리면서 `display: none !important`를 요소에 직접 단다.
  // 스타일시트로는 되돌릴 수 없어, 설정을 여는 동안 지켜보다가 그 표시만 떼어 낸다. 돌아오면 Paseo가 스스로 다시 정리한다.
  let frozen: Node[] = [];
  let watchUntil = 0;
  /** 얼어붙은 것이 그대로인데 뒤의 화면을 다시 찾아볼 시각 */
  let retryAt = 0;
  let missedAt = "";
  const isFrozen = ({ isConnected, style }: Node) =>
    isConnected && style.getPropertyValue("display") === "none" && style.getPropertyPriority("display") === "important";
  const thaw = () => {
    // 작업공간만 바꿀 때는 뒤의 화면이 생기지 않는다. 그동안 매 프레임 찾지 않는다.
    // 주소는 화면보다 조금 늦게 바뀌므로 그것도 함께 본다.
    const now = `${version()} ${web.location.pathname}`;
    if (frozen.length === 0 || (missedAt === now && Date.now() < retryAt)) return;
    if (!document.querySelector(BEHIND)) windows.check();
    if (!document.querySelector(BEHIND)) {
      retryAt = Date.now() + RETRY_MS;
      missedAt = now;
      return;
    }
    for (const node of frozen) if (isFrozen(node)) node.style.removeProperty("display");
    frozen = [];
  };
  const freezes = new web.MutationObserver((changes) => {
    const had = frozen.length;
    for (const { target } of changes) if (isFrozen(target)) frozen.push(target);
    if (frozen.length > had) retryAt = 0;
    thaw();
  });
  const stopWatching = () => {
    watchUntil = 0;
    frozen = [];
    freezes.disconnect();
  };
  const follow = () => {
    if (watchUntil === 0) return;
    thaw();
    if (Date.now() < watchUntil) web.requestAnimationFrame(follow);
    else stopWatching();
  };
  /** 누른 것이 설정을 여는 동작일 수 있으므로 잠깐만 지켜본다. */
  const watchFreezes = () => {
    if (!enabled || document.querySelector(BEHIND)) return;
    const idle = watchUntil === 0;
    watchUntil = Date.now() + WATCH_MS;
    if (!idle) return;
    for (const entry of Array.from(document.querySelectorAll(`${SHELL} ${DECK}[${LIVE}]`))) {
      freezes.observe(entry, { attributes: true, attributeFilter: ["style"], subtree: true });
    }
    follow();
  };

  const settingsShown = () => document.querySelector(`${SHELL} ${HIDDEN} + ${SHOWN} ${SETTINGS}`) !== null;
  const closeWindow = () => {
    if (settingsShown() || (!archived.close() && !surfaces.close())) document.querySelector(`${MODAL} :is(${CLOSE})`)?.click();
  };

  const onClick = (event: ModalEvent) => {
    remember(true);
    watchFreezes();
    if (!enabled) return;
    const behind = document.querySelector(BEHIND);
    windows.press(event.target as never);
    archived.press(event.target as never);
    if (pages.press(event.target as never, (document.querySelector(SETTINGS) ? behind : null) as never)) {
      event.preventDefault();
      event.stopPropagation();
    } else if (behind && event.target.matches?.(BEHIND) && !pages.close() && !windows.close()) {
      closeWindow();
    }
  };
  const typing = ({ key, ctrlKey, metaKey, altKey }: ModalEvent) =>
    !ctrlKey && !metaKey && !altKey && (key?.length === 1 || key === "Backspace" || key === "Process" || !!key?.startsWith("Arrow"));
  const onKey = (event: ModalEvent) => {
    if (enabled && event.key === "Escape" && !document.querySelector(OVERLAY)) {
      // 설정은 Paseo가 스스로 닫는다. 여기서도 닫으면 뒤로 두 번 간다.
      if (!pages.close() && !windows.close() && !settingsShown() && document.querySelector(`${MODAL} ${SURFACE}, [${ARCHIVED}]`)) closeWindow();
    }
    // 글자를 칠 때마다 입력창을 다시 재고 계산하지 않는다. 설정은 글자 하나로는 열리지 않는다.
    if (!typing(event)) {
      if (enabled) archived.press(event.target as never);
      remember(true);
      watchFreezes();
      setTimeout(release, 50);
    }
    release();
  };
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKey, true);

  const clear = () => {
    for (const name of [LIVE, DRAFT, HINT]) {
      for (const part of Array.from(document.querySelectorAll(`[${name}]`))) part.removeAttribute(name);
    }
  };
  return {
    check() {
      if (!enabled) return;
      windows.check();
      archived.check();
    },
    update(next) {
      enabled = next;
      if (enabled) {
        pages.check();
        windows.check();
        surfaces.check();
        archived.check();
      } else {
        pages.dispose();
        windows.dispose();
        surfaces.dispose();
        archived.dispose();
      }
      remember(false);
      release();
    },
    dispose() {
      enabled = false;
      pages.dispose();
      windows.dispose();
      surfaces.dispose();
      archived.dispose();
      stopWatching();
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
      clear();
      vars.dispose();
    },
  };
}
