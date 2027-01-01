import type { Roles } from "../shared/contracts";

// Material 3의 색 역할, 모양, 고도, 상태를 Paseo의 구성 요소에 입힌다.
// 색은 되도록 Paseo의 색 변수를 구성 요소 안에서만 바꿔, 안쪽 글자와 아이콘이 함께 따라오게 한다.
// 배경(--colors-surface0)과 강조색(--colors-accent)은 web.ts가 테마를 알아보는 데 쓰므로 루트에서 바꾸지 않는다.

export const SHAPE = { small: 8, medium: 12, large: 16, extraLarge: 28 } as const;
/** 진입은 빠르게 시작해 천천히 멈춘다(emphasized decelerate). */
export const ENTER = "cubic-bezier(0.05, 0.7, 0.1, 1)";
export const SCRIM = "rgba(0, 0, 0, 0.32)";
/** 그림자는 떠 있는 것에만 쓴다. */
export const LEVEL2 = "0 1px 2px rgba(0, 0, 0, 0.3), 0 2px 6px 2px rgba(0, 0, 0, 0.15)";
export const LEVEL3 = "0 1px 3px rgba(0, 0, 0, 0.3), 0 4px 8px 3px rgba(0, 0, 0, 0.15)";
/** 설정과 사용량 화면의 카드. touch.ts가 단다. */
export const CARD_ATTRIBUTE = "data-my-card";
const SETTINGS_PANES = ['[data-testid="settings-detail-pane"]', "[data-my-page]", "[data-my-window]"];
export const SETTINGS_PANE = `:is(${SETTINGS_PANES.join(", ")})`;
const PLUGIN_ITEM = '[data-testid^="plugin-sidebar-"][role="button"]';
export const USAGE_DIALOG = '[data-testid="usage-modal-layer"] [role="dialog"]';

const id = (name: string) => `[data-testid="${name}"]`;
const starts = (name: string) => `[data-testid^="${name}"]`;
const layer = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;
const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const checkMark = (color: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="3.5"><path d="M20 6 9 17l-5-5"/></svg>`)}`;

export function materialCss(on: string, roles: Roles): string {
  const at = (...selectors: string[]) => selectors.map((selector) => `${on} ${selector}`).join(", ");
  const menus = at("[data-menu-surface]", id("combobox-desktop-container"));
  const dialogs = at(id("command-center-panel"), USAGE_DIALOG);
  const track = "[data-switch-track]";
  // 화면이 뒤로 숨으면 Paseo가 글 입력 부분을 비우므로, 늘 남아 있는 첨부 단추로 찾는다.
  const stop = `${id("message-input-root")} [role="button"] > div`;
  const composer = `${id("message-input-root")} > div > div > div:has(${id("message-input-attach-button")})`;
  // 제목 줄의 단추 묶음: Git 작업, 에디터에서 열기, 스크립트. 앞 단추의 이름 뒤에 붙는 것이 펼침 단추다.
  const splits = [
    { first: "changes-primary-cta", caret: "changes-primary-cta-caret" },
    { first: "workspace-open-in-editor-primary", caret: "workspace-open-in-editor-caret" },
    { first: "workspace-scripts-button" },
  ].map(({ first, caret }) => ({ box: `div:has(> ${id(first)})`, first: id(first), caret: caret && id(caret) }));
  const gitMenu = id("changes-actions-menu-trigger");
  const callout = `${starts("worktree-setup-callout-")}[role="alert"]`;
  const markdown = "[data-paseo-markdown-image-sources]";
  const codeBlock = '[data-paseo-markdown-tag="pre"]';
  const taskBox = `${markdown} input[type="checkbox"]`;

  return [
    `${on} { ${Object.entries(roles)
      .map(([name, color]) => `--md-${kebab(name)}: ${color};`)
      .join(" ")} }`,

    // 색 역할: 채운 단추는 primary, 고른 것은 secondaryContainer, 위험은 error
    `${on} {
      --colors-primary: var(--colors-accent) !important;
      --colors-primary-foreground: var(--md-on-primary) !important;
      --colors-accent-foreground: var(--md-on-primary) !important;
      --colors-popover: var(--md-surface-container) !important;
      --colors-surface-hover: ${layer("var(--colors-foreground)", 8)} !important;
      --colors-surface-selected: var(--md-secondary-container) !important;
      --colors-surface-segment-thumb: var(--md-secondary-container) !important;
      --colors-interaction-highlight: ${layer("var(--colors-foreground)", 10)} !important;
      --colors-foreground-sidebar-hover: var(--colors-foreground) !important;
      --colors-foreground-sidebar-selected: var(--md-on-secondary-container) !important;
      --colors-border-focus: var(--colors-accent) !important;
      --colors-destructive: var(--md-error) !important;
      --colors-destructive-foreground: var(--md-on-error) !important;
      --colors-status-danger: var(--md-error) !important;
      --colors-status-success: var(--md-success) !important;
      --colors-status-warning: var(--md-warning) !important;
      --colors-status-merged: var(--md-merged) !important;
      --colors-status-dot-danger: var(--md-error) !important;
      --colors-status-dot-success: var(--md-success) !important;
      --colors-status-dot-warning: var(--md-warning) !important;
      --colors-status-dot-running: var(--colors-accent) !important; }`,
    `${at('[aria-selected="true"]')} { --colors-foreground: var(--md-on-secondary-container); --colors-foreground-muted: var(--md-on-secondary-container); }`,

    // 고른 플러그인 항목은 바탕이 단추를 감싼 판에 있다. 고른 워크스페이스 줄과 같은 모양으로 맞춘다.
    `${at(`:has(> ${PLUGIN_ITEM}[aria-selected="true"])`)} { border-radius: ${SHAPE.large}px !important; background-color: var(--md-secondary-container) !important; }`,

    // 모양: 누르는 것은 모두 16px. 28px 줄과 단추는 저절로 알약이 되고, 키가 큰 줄은 둥근 네모로 남는다.
    `${at('[role="button"]', '[role="tab"]', '[role="menuitem"]', '[role="option"]', '[role="checkbox"]')} { border-radius: ${SHAPE.large}px !important; }`,
    // 플러그인이 밑줄만 그은 탭과 머리글은 아래 모서리를 굴리면 줄이 휜다.
    `${at(`:is(${id("plugin-surface-body")}, ${id("plugin-panel-safe-area")}) :is([role="button"], [role="tab"])[style*="border-bottom-width"]:not([style*="border-top-width"])`)} { border-bottom-left-radius: 0 !important; border-bottom-right-radius: 0 !important; }`,
    `${at('[role="button"]:focus-visible', '[role="menuitem"]:focus-visible', '[role="switch"]:focus-visible')} { outline: 2px solid var(--colors-accent) !important; outline-offset: -2px; }`,

    // 메뉴와 대화창: 테두리 대신 바탕의 밝기로 띄운다.
    `${menus} { --colors-surface0: var(--md-surface-container); --colors-surface1: var(--md-surface-container);
      background-color: var(--md-surface-container) !important; border-color: transparent !important;
      border-radius: ${SHAPE.large + 4}px !important; box-shadow: ${LEVEL2} !important; }`,
    // 고른 줄은 사이드바의 줄과 같은 곡선으로 둔다. 창은 여백 4px만큼 더 둥글어야 두 곡선이 나란하다.
    `${at("[data-menu-item]")} { border-radius: ${SHAPE.large}px !important; }`,
    `${at(`${id("combobox-desktop-container")} [role="option"]`)} { margin-inline: 4px; border-radius: ${SHAPE.large}px !important; }`,
    // 좁은 창의 탭 목록은 줄에 역할이 없고, 줄과 그 안의 누르는 자리가 바탕을 따로 칠한다.
    `${at(`${id("combobox-desktop-container")} [data-combobox-option-index] > div`, `${id("combobox-desktop-container")} [data-combobox-option-index] > div > [tabindex]`)} { border-radius: ${SHAPE.large}px !important; }`,
    `${dialogs} { --colors-surface0: var(--md-surface-container-high); --colors-surface1: var(--md-surface-container-high);
      background-color: var(--md-surface-container-high) !important; border-color: transparent !important;
      border-radius: ${SHAPE.extraLarge}px !important; box-shadow: ${LEVEL3} !important; }`,
    `${at(`${id("command-center-results")} [role="button"]`)} { margin-inline: 8px; padding-inline: 8px !important; }`,
    `${at(id("command-center-tabs"))} { --colors-surface3: var(--md-secondary-container); }`,
    `${at(`${id("model-picker")} ${starts("model-provider-")}`, `${id("model-picker")} ${starts("model-row-")}`, id("model-picker-rail-profiles"), starts("model-fold-"))} { margin-inline: 4px; }`,
    `${at(`[role="dialog"]:has(${id("command-center-panel")}) > div:not(:has(${id("command-center-panel")}))`, '[data-testid$="-modal-backdrop"]')} { background-color: ${SCRIM} !important; }`,
    `${at('[role="tooltip"]')} { --colors-foreground: var(--md-inverse-on-surface); --colors-foreground-muted: var(--md-inverse-on-surface); --colors-popover-foreground: var(--md-inverse-on-surface);
      --colors-surface3: ${layer("var(--md-inverse-on-surface)", 14)}; background-color: var(--md-inverse-surface) !important; border-color: transparent !important;
      border-radius: ${SHAPE.small}px !important; box-shadow: none !important; }`,

    // 대화: 내 말은 색이 있는 말풍선, 입력창은 테두리 없는 큰 판
    `${at(id("user-message"))} { --colors-surface3: var(--md-secondary-container); }`,
    `${at(`${id("user-message")} [data-prompt-text]`)} { color: var(--md-on-secondary-container) !important; }`,
    `${at(`${id("user-message")} > div > div:has([data-prompt-text])`)} { border-radius: 20px 20px 4px 20px !important; }`,
    // 정지 단추는 Paseo가 빨강과 흰색을 직접 칠한다. 보내기 단추와 같은 강조색으로 맞춘다.
    `${at(`${stop}:has(> svg.lucide-square)`)} { background-color: var(--colors-accent) !important; }`,
    `${at(`${stop} > svg.lucide-square`, `${stop} > svg.lucide-square > *`)} { fill: var(--md-on-primary); stroke: var(--md-on-primary); }`,
    `${at(composer)} { --colors-surface1: var(--md-surface-container-high); --colors-border: transparent; --colors-border-accent: transparent;
      border-radius: ${SHAPE.extraLarge}px !important; }`,
    `${at(`${markdown} table`)} { border: 0 !important; border-collapse: separate !important; border-spacing: 0; overflow: hidden;
      border-radius: ${SHAPE.medium}px; background: var(--md-surface-container); }`,
    `${at(`${markdown} tr`)} { background: none !important; }`,
    `${at(`${markdown} th`, `${markdown} td`)} { border-width: 0 0 1px !important; }`,
    `${at(`${markdown} tr:last-child td`)} { border-bottom-width: 0 !important; }`,
    `${at(`${markdown} th`)} { font-weight: 500 !important; color: var(--colors-foreground-muted) !important; }`,
    `${at(`${markdown} blockquote`)} { border-inline-start: 4px solid var(--colors-accent) !important; border-radius: 4px ${SHAPE.medium}px ${SHAPE.medium}px 4px !important; background-color: var(--md-surface-container) !important; }`,
    `${at(`${markdown} code`)} { border-radius: 6px !important; }`,
    `${at(codeBlock)} { padding: 16px !important; border-radius: ${SHAPE.large}px !important; background-color: var(--md-surface-container) !important; }`,
    `${at(`${codeBlock} [role="button"]`)} { width: 28px; height: 28px; align-items: center; justify-content: center; background-color: var(--md-secondary-container) !important; }`,

    // 터미널: 글자가 칸의 가장자리에 붙지 않게 한다. 오른쪽에는 스크롤 막대 자리가 이미 있다.
    // 감싼 상자에 여백을 줘야 터미널이 줄어든 크기를 알아채고 줄 수를 다시 맞춘다.
    `${at(`:has(> ${id("terminal-surface")})`)} { padding: 8px 4px 8px 12px !important; }`,

    // 체크박스: 모서리 2px. 비었을 때는 테두리만, 고르면 primary로 채운다.
    `${at(taskBox)} { appearance: none; box-sizing: border-box; width: 16px !important; height: 16px !important; margin: 0 8px 2px 0 !important;
      border: 2px solid var(--colors-foreground-muted) !important; border-radius: 2px !important; background: none !important; }`,
    `${at(`${taskBox}:checked`)} { border-color: var(--colors-accent) !important; background: var(--colors-accent) url("${checkMark(roles.onPrimary)}") center / 14px no-repeat !important; }`,
    `${at(`${starts("sidebar-workspace-checkbox-")} > div`)} { border-width: 2px !important; border-radius: 2px !important; border-color: var(--colors-foreground-muted) !important; }`,
    `${at(`[aria-checked="true"] ${starts("sidebar-workspace-checkbox-")} > div`)} { border-color: var(--colors-accent) !important; }`,
    `${at(`${starts("sidebar-workspace-checkbox-")} svg *`)} { stroke: var(--md-on-primary) !important; }`,

    // 제목 줄의 단추: 이어 붙인 단추(split button). 맞닿은 모서리만 작게 남긴다.
    `${at(...splits.map(({ box }) => box))} { border-color: transparent !important; gap: 2px; overflow: visible !important; }`,
    `${at(gitMenu, ...splits.flatMap(({ box, first, caret }) => [`${box} > ${first}`, ...(caret ? [`${box} ${caret}`] : [])]))} { height: 26px; border: 0 !important; background-color: var(--md-secondary-container) !important;
      --colors-foreground: var(--md-on-secondary-container); --colors-foreground-muted: var(--md-on-secondary-container); }`,
    ...splits.flatMap(({ box, first, caret }) =>
      caret
        ? [
            `${at(`${box} ${first}:not(:only-child)`)} { border-radius: 13px 4px 4px 13px !important; }`,
            `${at(`${box} ${caret}`)} { border-radius: 4px 13px 13px 4px !important; }`,
          ]
        : [],
    ),

    // 사이드바의 안내는 떠 있는 카드
    `${at(callout)} { width: auto !important; margin: 8px; border: 0 !important; border-radius: ${SHAPE.large}px; background-color: var(--md-surface-container-high) !important; }`,
    `${at(`${callout} [data-testid*="-action-0"]`)} { --colors-foreground: var(--colors-accent); --my-press: var(--md-on-primary); }`,
    // 진행 막대: 찬 곳은 primary, 남은 곳은 secondaryContainer
    `${at(id("sidebar-usage-meter"))} { --colors-surface3: var(--md-secondary-container); --colors-surface4: var(--colors-accent); --colors-border: var(--colors-accent); }`,

    // 탭 줄과 탐색기 머리줄은 바탕의 밝기로 이미 나뉘어 있어 선을 지운다.
    `${at(id("workspace-tabs-row"), id("changes-repository-header"), id("changes-header"))} { --colors-border: transparent; border-color: transparent !important; }`,
    // 우측 사이드바: 탭 줄 아래의 1px 상자, 파일 머리줄 아래, 커밋 목록 위
    `${at(`${id("workspace-explorer-sidebar")}:has(> div) > :first-child > div > div:last-child:empty`)} { background-color: transparent !important; }`,
    `${at(id("files-pane-header"), `div:has(> ${id("commits-section-header")})`)} { border-color: transparent !important; }`,

    // 스위치: 52×32의 비율을 지키며 39×24로 줄인다. 데스크톱의 촘촘한 줄에 맞춘 크기다.
    `${at('[role="switch"]')} { --u: 0.75px; }`,
    `${at(`[role="switch"] ${track}`)} { position: relative; box-sizing: border-box; flex: none; width: calc(52 * var(--u)) !important; height: calc(32 * var(--u)) !important; padding: 0 !important;
      border: calc(2 * var(--u)) solid var(--colors-ring, var(--md-outline)); border-radius: 999px !important; background-color: var(--md-surface-container-highest) !important; transition: background-color 200ms, border-color 200ms; }`,
    `${at(`[role="switch"] ${track} > div`)} { position: absolute; left: calc(6 * var(--u)); top: calc(6 * var(--u)); width: calc(16 * var(--u)) !important; height: calc(16 * var(--u)) !important; margin: 0;
      transform: none !important; border-radius: 50% !important; box-shadow: none !important; background-color: var(--md-outline) !important;
      transition: left 200ms ${ENTER}, top 200ms ${ENTER}, width 200ms ${ENTER}, height 200ms ${ENTER}, background-color 200ms; }`,
    `${at(`[role="switch"][aria-checked="true"] ${track}`)} { border-color: var(--colors-accent); background-color: var(--colors-accent) !important; }`,
    `${at(`[role="switch"][aria-checked="true"] ${track} > div`)} { left: calc(22 * var(--u)); top: calc(2 * var(--u)); width: calc(24 * var(--u)) !important; height: calc(24 * var(--u)) !important; background-color: var(--md-on-primary) !important; }`,

    // 설정: 한 판 위에 더 밝은 카드를 얹고, 선은 지운다. 입력칸과 테두리 단추에는 outline을 돌려준다.
    `${at(id("settings-sidebar"), '[data-my-nav="settings-sidebar"]', ...SETTINGS_PANES)} { --colors-surface0: var(--md-settings); --colors-surface-sidebar: var(--md-settings);
      --colors-surface1: var(--md-settings-card); --colors-surface2: var(--md-surface-container-highest); --colors-border: transparent; background-color: var(--md-settings) !important; }`,
    `${at(`${SETTINGS_PANE} [role="button"]`, `${SETTINGS_PANE} div:has(> input)`, `${SETTINGS_PANE} input`, `${SETTINGS_PANE} textarea`)} { --colors-border: var(--md-outline); --colors-surface3: var(--md-secondary-container); }`,
    `${at(`[${CARD_ATTRIBUTE}]`)} { border-radius: 20px !important; }`,
    `${at(`${USAGE_DIALOG} [${CARD_ATTRIBUTE}]`)} { --colors-surface3: var(--md-secondary-container); --colors-status-success: var(--colors-accent);
      border-color: transparent !important; background-color: var(--md-surface-container-highest) !important; }`,
  ].join("\n");
}
