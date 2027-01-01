import { LEVEL2, SHAPE } from "./material-css";

// 대화 화면의 부속: 이미지 첨부, 왼쪽의 턴 목록, 입력창 위의 백그라운드 작업.

const id = (name: string) => `[data-testid="${name}"]`;
/** 입력창과 내 메시지에서 첨부 하나의 크기 */
const DRAFT_THUMB = 56;
const SENT_THUMB = 80;
const REMOVE = 20;

export function chatCss(on: string): string {
  const at = (...selectors: string[]) => selectors.map((selector) => `${on} ${selector}`).join(", ");
  const line = id("attachment-line");
  /** 이미지 첨부 하나. 파일 첨부에는 `img`가 없어 원래의 이름표로 남는다. */
  const image = `${line} div:has(> button > div > img)`;
  const tray = id("composer-attachment-tray");
  /** 이미지가 든 내 메시지의 말풍선 */
  const bubble = `${id("user-message")} > div > div:has(img)`;
  const square = (size: number, radius: number) => `box-sizing: border-box; width: ${size}px !important; height: ${size}px !important; border-radius: ${radius}px !important;`;
  const thumb = (area: string, size: number, radius: number) => [
    `${at(`${area} ${image}`)} { position: relative; ${square(size, radius)} flex: none; overflow: visible !important; border: 0 !important; background: none !important; }`,
    `${at(`${area} ${image} > button:first-child`, `${area} ${image} > button:first-child > div:first-child`)} { ${square(size, radius)} max-width: none; padding: 0 !important; }`,
  ];

  const more = id("user-message-preview-control");
  const rail = id("chat-outline-rail");
  // `:has()`는 드문 표시 속성이 되어, 목록 밖의 요소에는 이 규칙을 대 보지 않게 한다(`marks.ts`).
  const segments = `${rail}:has(> div) > div`;
  const tick = `${segments} > [role="tab"]`;
  const railFace = "var(--md-surface-container)";
  const pill = `[role="button"]:has(> div > [data-testid$="-segment-0"])`;
  const panel = id("background-work-panel");

  return [
    // 이미지 첨부: 이름 대신 정사각형 미리보기
    ...thumb(tray, DRAFT_THUMB, SHAPE.medium),
    ...thumb(id("user-message"), SENT_THUMB, SHAPE.large),
    `${at(`${image} > button:first-child > div:first-child ~ *`)} { display: none !important; }`,
    `${at(`${image} > button:first-child > div:first-child > *`)} { background-size: cover !important; background-position: center !important; }`,
    `${at(line, `${line} > div`)} { height: auto !important; max-height: none !important; align-items: center; overflow: visible !important; }`,
    `${at(`${tray} ${image} > button:last-child:not(:first-child)`)} { position: absolute !important; top: -6px; right: -6px; width: ${REMOVE}px !important; height: ${REMOVE}px !important; margin: 0 !important; border-radius: ${REMOVE / 2}px !important;
      align-items: center; justify-content: center; background-color: var(--md-surface-container-highest) !important; box-shadow: ${LEVEL2}; }`,
    `${at(tray)} { padding-bottom: 12px; border-bottom: 1px solid color-mix(in srgb, var(--md-outline) 35%, transparent); }`,

    // 보낸 메시지: 이미지는 말풍선 밖 위쪽에 두고, 색은 글에만 칠한다.
    // 긴 글을 접어 두는 상자가 안에 있으므로 넘침은 건드리지 않는다.
    `${at(bubble)} { padding: 0 !important; border-radius: 0 !important; background: none !important; align-items: flex-end; }`,
    `${at(`${bubble} > div`, `${bubble} > div > div`)} { align-items: flex-end; }`,
    `${at(`${bubble} [data-prompt-text]`)} { padding: 16px; border-radius: 20px 20px 4px 20px; background-color: var(--md-secondary-container); }`,
    // 긴 글의 "더 보기" 줄은 말풍선 아래쪽으로 이어 붙인다.
    `${at(`${bubble}:has(${more}) [data-prompt-text]`)} { border-radius: 20px 20px 0 0; }`,
    `${at(`${bubble} ${more}`)} { box-sizing: border-box; align-self: stretch; height: auto !important; padding: 4px 16px 12px !important; border-radius: 0 0 4px 20px; background-color: var(--md-secondary-container); }`,
    `${at(`${bubble} ${more} stop`)} { stop-color: var(--md-secondary-container); }`,

    // 턴 목록: 눈금을 알약 모양 판에 담고, 지금 보는 턴은 primary로 표시한다. 판의 높이는 눈금 수를 따라간다.
    `${at(`${segments}`)} { width: 34px !important; background-color: ${railFace}; }`,
    `${at(`${segments}:first-child::before`, `${segments}:last-child::after`)} { content: ""; position: absolute; left: 0; right: 0; height: 12px; background-color: ${railFace}; }`,
    `${at(`${segments}:first-child::before`)} { bottom: 100%; border-radius: ${SHAPE.large}px ${SHAPE.large}px 0 0; }`,
    `${at(`${segments}:last-child::after`)} { top: 100%; border-radius: 0 0 ${SHAPE.large}px ${SHAPE.large}px; }`,
    `${at(tick)} { align-items: center !important; padding: 0 !important; }`,
    `${at(`${tick} > div`)} { background-color: color-mix(in srgb, var(--colors-foreground-muted) 50%, transparent) !important; }`,
    `${at(`${segments}:hover > [role="tab"] > div`)} { background-color: var(--colors-foreground) !important; }`,
    `${at(`${tick}[aria-selected="true"] > div`)} { height: 4px !important; background-color: var(--colors-accent) !important; }`,
    `${at(id("chat-outline-preview"), id("chat-outline-list"))} { --colors-surface2: var(--md-secondary-container); border-color: transparent !important; border-radius: ${SHAPE.medium}px !important;
      background-color: var(--md-surface-container-high) !important; box-shadow: ${LEVEL2} !important; }`,
    `${at(`${id("chat-outline-list")} [role="option"]`)} { border-radius: ${SHAPE.small}px !important; }`,

    // 입력창 위의 작업 표시: 색이 있는 tonal 알약
    `${at(pill)} { --colors-foreground: var(--md-on-secondary-container); --colors-foreground-muted: var(--md-on-secondary-container);
      border-color: transparent !important; background-color: var(--md-secondary-container) !important; }`,
    `${at(`${pill} > *`)} { color: var(--md-on-secondary-container); }`,
    `${at(`${panel} [role="button"]`)} { --colors-foreground: var(--md-on-secondary-container); border-color: transparent !important; background-color: var(--md-secondary-container) !important; }`,
  ].join("\n");
}
