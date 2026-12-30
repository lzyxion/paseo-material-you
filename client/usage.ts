import { Platform } from "react-native";
import { RAIL_ATTRIBUTE, USAGE_PITCH, USAGE_WIDE_RAISE } from "./rail-css";

// 펼친 사이드바의 사용량. Paseo는 폭이 조금만 모자라도 막대를 빼고 글자만 남긴다.
// 막대를 값에서 직접 그려, 어떤 배치를 고르든 제공자마다 한 줄에 막대와 값이 보이게 한다.

interface Node {
  readonly textContent: string | null;
  readonly style: {
    getPropertyValue(name: string): string;
    setProperty(name: string, value: string): void;
  };
  querySelectorAll(selector: string): ArrayLike<Node>;
  getAttribute(name: string): string | null;
  toggleAttribute(name: string, force: boolean): boolean;
}
const web = Platform.OS === "web" ? (globalThis as unknown as { document: { querySelectorAll(selector: string): ArrayLike<Node> } }) : null;

const PANEL = '[data-testid="agent-list-panel"]';
const USAGE = '[data-testid="sidebar-usage"]';
const SOURCE = '[data-testid="sidebar-usage-source"]';
const METER = '[data-testid="sidebar-usage-meter"]';
const VALUE = '[data-testid="sidebar-usage-pinned-value"]';
/** 퍼센트가 있어 막대를 그릴 값 */
const LIMIT = "data-my-limit";
/** 한도가 하나뿐인 제공자의 값. 줄을 끝까지 채운다. */
const ONLY = "data-my-only";
/** 막대 옆의 글자(`100% 5h`)가 차지하는 폭. 자릿수가 달라도 막대 길이가 같도록 고정한다. */
const TEXT = 54;
/** 사용량 한 줄의 높이 */
const LINE = 16;
/** 폭이 모자라 Paseo가 기간(`5h`)을 뺀 값 */
const SHORT = "data-my-short";
const SHORT_TEXT = 36;

const write = (node: Node, name: string, value: string) => {
  if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
};

export function markUsageLimits(): void {
  for (const usage of Array.from(web?.document.querySelectorAll(`${PANEL} ${USAGE}`) ?? [])) {
    const rows: Node[][] = [];
    for (const part of Array.from(usage.querySelectorAll(`${SOURCE}, ${VALUE}`))) {
      if (part.getAttribute("data-testid") === "sidebar-usage-source") rows.push([]);
      else rows[rows.length - 1]?.push(part);
    }
    write(usage, "--my-limits", String(Math.max(1, ...rows.map((row) => row.length))));
    for (const row of rows) {
      for (const value of row) {
        const percent = /(\d+(?:\.\d+)?)\s*%/.exec(value.textContent ?? "")?.[1];
        value.toggleAttribute(LIMIT, percent !== undefined);
        value.toggleAttribute(ONLY, row.length === 1);
        value.toggleAttribute(SHORT, value.querySelectorAll("*").length === 0);
        if (percent !== undefined) write(value, "--my-limit", String(Math.min(Number(percent), 100)));
      }
    }
  }
}

export function usageCss(on: string): string {
  const usage = `${on} ${PANEL}:not([${RAIL_ATTRIBUTE}] *) ${USAGE}`;
  const rows = `${usage} > div:has(${SOURCE})`;
  return [
    `${usage} { height: auto !important; max-height: none !important; padding-block: 8px !important; margin-bottom: ${USAGE_WIDE_RAISE}px !important; }`,
    `${rows} { display: grid !important; grid-template-columns: auto repeat(var(--my-limits, 1), minmax(0, 1fr)); grid-auto-rows: ${LINE}px; gap: ${USAGE_PITCH - LINE}px 8px !important; align-items: center;
      max-height: none !important; overflow: visible !important; }`,
    // 좁을 때 Paseo가 제공자마다 묶는 상자는 풀어서 같은 칸에 놓는다.
    `${rows} > div:not([data-testid]) { display: contents !important; }`,
    `${rows} ${METER} { display: none !important; }`,
    `${rows} ${SOURCE} { grid-column: 1; margin: 0 !important; }`,
    `${rows} ${VALUE} { display: flex !important; align-items: center; justify-content: flex-end; min-width: 0; margin: 0 !important; }`,
    `${rows} ${VALUE}[${ONLY}] { grid-column: 2 / -1; }`,
    `${rows} ${VALUE}[${LIMIT}]::before { content: ""; flex: none; width: max(8px, calc(100% - ${TEXT}px)); height: 6px; margin-right: auto; border-radius: 3px;
      background: linear-gradient(var(--colors-accent) 0 0) left / calc(var(--my-limit, 0) * 1%) 100% no-repeat var(--md-secondary-container); }`,
    `${rows} ${VALUE}[${SHORT}]::before { width: calc(100% - ${SHORT_TEXT}px); }`,
    `${rows} ${VALUE} > * { margin-left: 4px; }`,
  ].join("\n");
}
