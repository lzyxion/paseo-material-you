import { LEVEL2, SHAPE } from "./material-css";
import { popIn } from "./motion";
import { HERE, stateCss } from "./rail-state";
import { INITIAL, TREE, TREE_ITEM, TREE_OPEN, treeCss } from "./rail-tree";

// 펼친 사이드바는 Paseo의 원래 배치를 그대로 둔다. 막대는 맨 위 단추만 세로로 쌓고, 그 아래의 목록과 바닥글은
// 원래 높이를 지켜 접고 펼 때 아이콘이 위아래로 움직이지 않게 한다.

/** 접힘과 펼침 판 표시는 사이드바 자리에 단다. 루트에 두면 바뀔 때마다 대화까지 다시 계산한다. */
export const RAIL_ATTRIBUTE = "data-material-you-rail";
/** 지금 펼친 판의 이름(tools, plugins, view) */
export const FLYOUT_ATTRIBUTE = "data-material-you-flyout";
export const TOOLS = '[data-testid="sidebar-footer-bottom-line"]';
export const MORE = "[data-my-more]";
/** 펼침 판으로 옮길 도구. 설정은 막대 맨 아래에 남는다. */
export const TOOL = `${TOOLS} [role="button"]:not([data-testid="sidebar-settings"])`;
/** 플러그인이 사이드바 위쪽에 넣은 항목 */
export const PLUGIN = '[data-testid="sidebar-nav-scroll"] [data-testid^="plugin-sidebar-"]';
/** 플러그인이 바닥글에 넣은 이름 줄. 막대에서는 아이콘만 보여 이름을 도움말로 단다. */
export const FOOTER_PLUGIN = `[data-testid="sidebar-footer"] [data-testid^="plugin-sidebar-footer-"]:not(${TOOLS} *)`;
/** 플러그인이 목록 대신 그리는 화면 */
export const VIEW = '[data-testid="plugin-sidebar-view"]';
/** 목록을 묶는 머리글. 프로젝트 말고도 프로젝트 없이 만든 것과 상태별 묶음이 같은 모양의 줄을 쓴다. */
export const PROJECT =
  ':is([data-testid^="sidebar-project-row-"], [data-testid="sidebar-no-project-group-header"], [data-testid^="sidebar-status-group-"]:not([data-testid*="-rows-"], [data-testid*="-show-more-"]))';
export const WORKSPACE = '[data-testid^="sidebar-workspace-row-"]';
/** 머리글 없이 놓인 줄. 고정한 것과, 묶지 않기로 한 목록의 줄이다. */
export const LOOSE = `:is([data-testid="sidebar-pinned-section"], [data-testid="sidebar-status-group-rows-all"]) ${WORKSPACE}`;
/** 워크스페이스가 없는 프로젝트에 대신 놓이는 "새 워크스페이스" 줄 */
export const NEW_ROW = '[data-testid^="sidebar-project-new-workspace-row-"]';
/** 막대에서 사용량을 아래쪽 단추에서 띄우는 거리 */
const USAGE_RAISE = 8;

export const WIDTH = 40;
/** 사용량 고리와 그 아래 숫자의 높이. 펼쳤을 때의 줄 높이에 가깝도록 작게 잡는다. */
const RING = 20;
const NUMBER = 11;
/** 고리 하나와 숫자, 그 아래 틈까지의 높이. 펼친 사이드바의 사용량 줄도 이 간격을 따른다. */
export const USAGE_PITCH = RING + NUMBER + 4;
/** 펼친 사이드바의 사용량을 띄우는 거리. 접고 펼 때 제공자 아이콘이 위아래로 움직이지 않는 값이다. */
export const USAGE_WIDE_RAISE = USAGE_RAISE + 28;
/** 고리 아래의 숫자가 들어갈 여백. 펼친 사이드바의 사용량과 가장 가까운 자리에 두려고 그 이상은 띄우지 않는다. */
const LIFT = `${NUMBER + 1 + USAGE_RAISE}px`;
const TOOL_SIZE = 32;
const BUTTON = 28;
/** 위쪽에 쌓은 단추 세 개의 높이. 플러그인 모음 단추가 있으면 그만큼 늘어난다. */
const STACK = 90;
/** 펼쳤을 때 위쪽 줄(36px), 구분선(1px), 목록 머리글(32px)이 차지하는 높이 */
const WIDE_HEAD = 69;

const id = (name: string) => `[data-testid="${name}"]`;
const starts = (name: string) => `[data-testid^="${name}"]`;
const status = (name: string) => id(`workspace-status-indicator-${name}`);
const top = id("sidebar-top-chrome");
const plugins = id("sidebar-nav-scroll");
const footer = id("sidebar-footer");
const usage = id("sidebar-usage");
const source = id("sidebar-usage-source");
const listHead = `div:has(> ${id("sidebar-workspaces-section-header")})`;
const column = `div:has(> ${footer})`;
/** 바닥글에서 사용량과 플러그인 이름 줄을 담은 상자 */
const footerBox = `${footer} > div:not(${TOOLS}, :has(+ ${TOOLS}))`;
const usageRow = `${footerBox} > div:has(${usage})`;
const footerRow = `${footerBox} > div:not(:has(${usage})) > div`;
const ringMask = `radial-gradient(circle, transparent ${RING / 2 - 3}px, #000 ${RING / 2 - 2.5}px)`;

/** 사용량 값과 도구 순서는 rail.ts가 표시로 달아 둔다. */
export function railCss(on: string): string {
  const slot = `${on} [data-testid="wide-shell"] [data-testid="leading-region-slot"]`;
  const list = `[data-testid="agent-list-panel"]`;
  const panel = `${slot}[${RAIL_ATTRIBUTE}] ${list}`;
  const at = (...selectors: string[]) =>
    selectors.map((selector) => `${panel} ${selector}`).join(", ");
  /** 막대에 줄여 넣은 줄. 오른쪽에 띄운 묶음은 펼친 모습 그대로 둔다. `:where`라 우선순위는 `at`과 같다. */
  const small = (...selectors: string[]) =>
    at(...selectors.map((selector) => selector.replace(/(?=::|$)/, `:not(:where([${TREE_OPEN}] *))`)));
  const open = `${slot}[${RAIL_ATTRIBUTE}][${FLYOUT_ATTRIBUTE}]`;
  const panelOpen = `${open} ${list}`;
  const opened = (name: string) =>
    `${slot}[${RAIL_ATTRIBUTE}][${FLYOUT_ATTRIBUTE}="${name}"] ${list}`;
  const flyout = `box-sizing: border-box; -webkit-app-region: no-drag; border-radius: ${SHAPE.large}px; background: var(--md-surface-container); box-shadow: ${LEVEL2};`;

  return [
    `${panel}, ${panel} > div { width: ${WIDTH}px !important; min-width: 0 !important; overflow: hidden; }`,
    // 움직임 값이 남아 있으면 펼침 판이 막대 안에 갇힌다.
    `${panel} { transform: none !important; }`,

    // 글자가 있어야 뜻이 통하는 것은 숨긴다.
    `${at(
      listHead,
      id("sidebar-usage-meter"),
      id("sidebar-usage-pinned-value"),
      id("sidebar-top-scrim"),
      id("left-sidebar-resize-handle"),
      '[role="alert"]',
    )} { display: none !important; }`,
    `${small(
      starts("sidebar-project-new-worktree-"),
      id("sidebar-no-project-new-workspace"),
      id("sidebar-group-chevron"),
    )} { display: none !important; }`,

    // 위쪽 단추를 세로로 쌓는다. 목록은 펼쳤을 때와 같은 높이에서 시작하고, 단추가 그보다 길면 단추 아래로 밀린다.
    // 플러그인 항목이 원래 차지하던 높이(--my-nav)는 rail.ts가 잰다. 창이 낮으면 목록이 남도록 반까지만 띄운다.
    `${at(top)} { flex: none; height: max(${STACK}px, min(50vh, calc(var(--my-head, ${WIDE_HEAD}px) + var(--my-nav, 0px)))) !important; }`,
    `${at(`${top}:has(${MORE})`)} { min-height: ${STACK + BUTTON}px; }`,
    `${at(`${top} > div`)} { flex-direction: column; height: auto !important; padding: 5px 0 !important; gap: 2px; align-items: center; }`,
    // 설정 창이 떠 있는 동안 Paseo가 접기 단추를 뺀다. 뒤에 비치는 나머지 단추가 밀리지 않게 자리를 남긴다.
    `${at(`${top}:not(:has(${id("menu-button")})) > div`)} { padding-top: ${5 + BUTTON}px !important; }`,
    `${at(`${top} > div > div:not([data-testid])`)} { flex: none; flex-direction: column; margin: 0; }`,
    `${at(id("menu-button"))} { margin: 0 !important; }`,
    `${at(id("sidebar-nav-separator"))} { display: none !important; }`,

    // 플러그인 항목은 모음 단추를 누르면 원래 목록을 그대로 띄워 이름까지 보인다.
    `${at(plugins)} { position: fixed; left: ${WIDTH + 4}px; top: 88px; z-index: 1; visibility: hidden; width: 220px; height: auto;
      max-height: 60vh; margin: 0; padding: 4px 0 !important; scrollbar-width: thin; ${flyout} }`,
    `${opened("plugins")} ${plugins} { visibility: visible; ${popIn} }`,

    // 목록의 좌우 여백이 막대보다 넓게 잡혀 있어, 줄을 조금 넓혀 아이콘을 막대 가운데에 맞춘다.
    `${small(PROJECT, WORKSPACE)} { overflow: hidden; margin-left: -3px !important; margin-right: -4px !important; padding-left: 7px !important; border-radius: ${SHAPE.large}px; }`,
    `${small(`${PROJECT} > div`, `${WORKSPACE} > div`)} { flex: none !important; width: 240px !important; }`,

    // 막대에는 묶음의 아이콘만 남긴다. 그 아래 줄은 아이콘을 누르면 오른쪽에 뜬다.
    `${small(
      starts("sidebar-workspace-list-"),
      `${WORKSPACE}:not(${LOOSE})`,
      NEW_ROW,
      '[data-testid*="-show-more-"]',
      `:is(${PROJECT}, ${LOOSE}) ${id("project-status-badge")}`,
    )} { display: none !important; }`,
    `${small(`:is(${PROJECT}, [${TREE_ITEM}])[${HERE}]`)} { background-color: var(--md-secondary-container) !important; }`,
    ...stateCss(at),

    // 고정 묶음의 머리글은 글자뿐이라 자리만 남긴다.
    `${at(starts("sidebar-pinned-section-header"))} { visibility: hidden; }`,

    // 쉬는 워크스페이스는 모두 같은 점이라 이름의 첫 글자로 구별한다. 새 소식이 있으면 점을 귀퉁이에 남긴다.
    `${small(`${status("done")}[${INITIAL}]`, `${status("attention")}[${INITIAL}]`)} { position: relative; overflow: visible; }`,
    `${small(`${status("done")}[${INITIAL}]::before`, `${status("attention")}[${INITIAL}]::before`)} { content: attr(${INITIAL}); font: 500 12px/20px var(--fontFamily-ui, system-ui); color: var(--colors-foreground-muted); }`,
    `${small(`${status("attention")}[${INITIAL}]::before`, `${WORKSPACE}[aria-selected="true"] [${INITIAL}]::before`)} { color: var(--colors-foreground); }`,
    `${small(`${status("done")}[${INITIAL}] > *`)} { display: none; }`,
    `${small(`${status("attention")}[${INITIAL}] > *`)} { position: absolute; top: 0; right: -5px; }`,

    ...treeCss(at, SHAPE.large, WIDTH + 4, `${flyout} ${popIn}`),
    // 플러그인이 목록을 통째로 바꿨는데 줄여 넣을 수 없는 모양이면, 단추를 눌렀을 때 원래 폭의 판으로 띄운다.
    `${at(`${VIEW}:not([${TREE}])`)} { position: fixed !important; left: ${WIDTH + 4}px; top: 44px; bottom: 12px; z-index: 1; visibility: hidden;
      width: 300px !important; height: auto !important; overflow: hidden auto; ${flyout} }`,
    `${opened("view")} ${VIEW} { visibility: visible; ${popIn} }`,

    // 사용량은 아이콘을 두른 고리로 그린다. 펼쳤을 때와 같은 순서로 위에서 아래로 쌓인다.
    `${at(footer)} { order: 2; }`,
    `${at(footerBox)} { padding-left: 0 !important; padding-right: 0 !important; }`,
    `${at(usageRow, usage, `${usage} > div`, `${usage} > div > div:not([data-testid])`)} { flex: none !important; flex-wrap: nowrap !important; height: auto !important; max-height: none !important; overflow: visible !important; align-items: center; }`,
    `${at(usage)} { align-self: center; width: ${WIDTH}px !important; padding: 0 !important; background: none !important; }`,
    `${at(`${usage} > div`, `${usage} > div > div:not([data-testid])`)} { flex-direction: column !important; width: ${WIDTH}px !important; gap: ${USAGE_PITCH - RING}px !important; }`,
    `${at(usageRow)} { margin-bottom: ${LIFT}; }`,
    `${at(source)} { flex: none; margin: 0 !important; width: ${RING}px !important; height: ${RING}px !important; align-items: center !important; justify-content: center !important; }`,
    `${at(`${source} svg`)} { transform: scale(0.8); }`,
    `${at(`${source}::before`)} { content: ""; position: absolute; top: 0; left: 0; width: ${RING}px; height: ${RING}px; border-radius: 50%;
      background: conic-gradient(var(--colors-accent) calc(var(--my-usage, 0) * 1%), transparent 0 calc(var(--my-usage, 0) * 1% + 4%), var(--md-secondary-container) 0 96%, transparent 0);
      -webkit-mask: ${ringMask}; mask: ${ringMask}; }`,
    `${at(`${source}::after`)} { content: attr(data-my-usage); position: absolute; top: ${RING}px; left: 0; width: ${RING}px;
      text-align: center; font: 500 10px/${NUMBER}px system-ui, sans-serif; color: var(--colors-foreground); }`,
    `${at(`${footer} > div:has(+ ${TOOLS})`)} { visibility: hidden; }`,

    `${at(footerRow)} { width: 28px !important; margin-left: 4px !important; overflow: hidden; }`,
    `${at(`${footerRow} > *`)} { width: 240px !important; }`,
    `${at(`${footerRow}:not(:has(svg, img))`)} { visibility: hidden; }`,

    // 맨 아래에 설정을, 그 위에 펼침 단추를 둔다. 나머지 도구는 원래 순서대로 펼침 단추 옆에 펼친다.
    `${at(TOOLS)} { flex-direction: column; align-items: center; height: auto !important; padding-top: 0 !important; padding-left: 0 !important; padding-right: 0 !important; }`,
    `${at(`${TOOLS} > div:not([data-testid])`)} { flex: none; margin: 0; }`,
    // 데스크톱 앱은 사이드바 위쪽을 창을 끄는 영역으로 덮는다. 빼 두지 않으면 누르기가 창 끌기로 먹힌다.
    `${at(MORE)} { all: unset; position: relative; -webkit-app-region: no-drag; box-sizing: border-box; width: ${BUTTON}px; height: ${BUTTON}px; border-radius: ${BUTTON / 2}px; flex: none; cursor: pointer;
      display: flex; align-items: center; justify-content: center; color: var(--colors-foreground-muted); }`,
    `${at(`${TOOLS} ${MORE}`)} { order: -1; }`,
    `${at(`${MORE}:hover`)} { background: var(--md-secondary-container); color: var(--md-on-secondary-container); }`,
    `${at(`${MORE}:focus-visible`)} { outline: 2px solid var(--colors-accent); }`,
    `${at(`${column} > ${MORE}`)} { order: 1; align-self: center; margin: 6px 0 auto; }`,
    `${opened("tools")} ${TOOLS} ${MORE}, ${opened("plugins")} ${top} ${MORE}, ${opened("view")} ${column} > ${MORE} { background: var(--md-secondary-container); color: var(--md-on-secondary-container); }`,
    `${opened("tools")} ${TOOLS} ${MORE} svg { transform: rotate(180deg); }`,

    // 자리는 rail.ts가 센 순서(--my-tool)와 개수(--my-tools)로 정한다.
    // 닫을 때 없애지 않고 감추기만 해야, 도구가 띄운 메뉴가 붙을 자리를 잃지 않는다.
    `${at(TOOL)} { position: fixed !important; margin: 0 !important; visibility: hidden; z-index: 1; width: ${BUTTON}px; height: ${BUTTON}px;
      left: calc(${WIDTH + 10}px + var(--my-tool, 0) * ${TOOL_SIZE}px); bottom: ${6 + BUTTON}px; }`,
    `${opened("tools")} ${TOOL} { visibility: visible; ${popIn} }`,
    `${opened("tools")} ${TOOLS}::before { content: ""; position: fixed; left: ${WIDTH + 4}px; bottom: ${1 + BUTTON}px;
      width: calc(var(--my-tools, 0) * ${TOOL_SIZE}px + 8px); height: 38px; ${flyout} ${popIn} }`,
    `@media (prefers-reduced-motion: reduce) { ${panelOpen} * , ${panelOpen} *::before { animation: none !important; } }`,
    `${open} { z-index: 10; }`,
    `${panelOpen}, ${panelOpen} > div { overflow: visible !important; clip-path: none !important; }`,
  ].join("\n");
}
