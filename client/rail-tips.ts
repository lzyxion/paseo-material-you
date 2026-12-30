import { Platform } from "react-native";
import { LEVEL2, SHAPE } from "./material-css";
import { FOOTER_PLUGIN, MORE, PROJECT, RAIL_ATTRIBUTE, WIDTH } from "./rail-css";

// 아이콘 막대의 도움말. 이름이 가려진 것에는 직접 그린 도움말을 띄우고, Paseo가 띄우는 도움말도 같은 자리로 옮긴다.
// 막대가 좁아 위아래로 띄우면 옆 아이콘을 가리므로 모두 오른쪽에 둔다. 자리는 CSS의 anchor로 정한다.

interface Node {
  textContent: string | null;
  closest(selector: string): Node | null;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  append(node: Node): void;
  remove(): void;
}
type Listener = (event: { readonly target: Node }) => void;
interface TipGlobals {
  document: {
    documentElement: Node;
    body: Node;
    createElement(tag: "div"): Node;
    addEventListener(type: "pointerover" | "pointerdown", listener: Listener, capture: true): void;
    removeEventListener(type: "pointerover" | "pointerdown", listener: Listener, capture: true): void;
  };
}

const web = Platform.OS === "web" ? (globalThis as unknown as TipGlobals) : null;
/** 도움말로 보일 이름. rail.ts가 단다. */
export const TIP_NAME = "data-my-title";
/** 마우스가 올라간 막대의 항목 */
const ANCHOR = "data-my-tip-anchor";
/** 막대의 도움말이 떠 있는 동안 루트에 다는 표시 */
const ACTIVE = "data-my-rail-tip";
const TIP = "data-my-tip";
const id = (name: string) => `[data-testid="${name}"]`;
const RAIL = `[${RAIL_ATTRIBUTE}] ${id("agent-list-panel")}`;
const ITEMS = [
  id("menu-button"),
  id("sidebar-search"),
  id("sidebar-global-new-workspace"),
  id("sidebar-settings"),
  // 판이 떠 있는 묶음은 이름이 판에 보인다.
  `${PROJECT}:not([data-my-tree-copy] *, [data-my-tree-open] *)`,
  '[data-my-tree-item="head"]:not([data-my-tree-copy] *)',
  FOOTER_PLUGIN,
  MORE,
]
  .map((item) => `${RAIL} ${item}`)
  .join(", ");
const SHOW_MS = 400;
/** 떠난 뒤 사라지는 동안에는 도움말이 원래 자리로 튀지 않게 붙들어 둔다. */
const LEAVE_MS = 200;

export function railTipsCss(on: string): string {
  const beside = `position: fixed !important; position-anchor: --my-rail-tip; inset: auto !important; left: ${WIDTH + 6}px !important; top: anchor(center) !important; translate: 0 -50%;`;
  return [
    `[${ANCHOR}] { anchor-name: --my-rail-tip !important; }`,
    `@supports (top: anchor(center)) { ${on}[${ACTIVE}] [role="tooltip"] { ${beside} } }`,
    `${on} [${TIP}] { z-index: 1000; box-sizing: border-box; max-width: 280px; padding: 5px 10px; border-radius: ${SHAPE.small}px; pointer-events: none;
      overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 14px/20px var(--fontFamily-ui, system-ui); color: var(--md-inverse-on-surface); box-shadow: ${LEVEL2}; }`,
    `@media (prefers-reduced-motion: no-preference) { ${on} [${TIP}] { animation: material-you-fade 120ms ease-out; } }`,
    // 워크스페이스 카드는 메뉴와 같은 판으로 그린다.
    `${on} ${id("workspace-hover-card")} { border-color: transparent !important; border-radius: ${SHAPE.medium}px !important; background-color: var(--md-surface-container-high) !important; box-shadow: ${LEVEL2} !important; }`,
  ].join("\n");
}

export interface RailTips {
  hide(): void;
  dispose(): void;
}

export function createRailTips(): RailTips {
  if (!web) return { hide() {}, dispose() {} };
  const { document } = web;
  const root = document.documentElement;
  let item: Node | null = null;
  let tip: Node | null = null;
  let showing: ReturnType<typeof setTimeout> | undefined;
  let leaving: ReturnType<typeof setTimeout> | undefined;

  const hide = () => {
    clearTimeout(showing);
    tip?.remove();
    tip = null;
  };
  const release = () => {
    root.removeAttribute(ACTIVE);
    item?.removeAttribute(ANCHOR);
    item = null;
  };
  const show = (name: string) => {
    tip = document.createElement("div");
    tip.setAttribute("role", "tooltip");
    tip.setAttribute(TIP, "");
    tip.textContent = name;
    document.body.append(tip);
  };
  const onOver: Listener = ({ target }) => {
    const next = target.closest?.(ITEMS) ?? null;
    if (next && next === item) {
      clearTimeout(leaving);
      if (tip || leaving === undefined) return;
    }
    if (!next) {
      if (!item || leaving !== undefined) return;
      hide();
      leaving = setTimeout(() => {
        leaving = undefined;
        release();
      }, LEAVE_MS);
      return;
    }
    clearTimeout(leaving);
    leaving = undefined;
    // 바로 옆 항목으로 옮겨 갈 때는 기다리지 않고 이어서 보인다.
    const quick = tip !== null;
    hide();
    if (item !== next) item?.removeAttribute(ANCHOR);
    item = next;
    item.setAttribute(ANCHOR, "");
    root.setAttribute(ACTIVE, "");
    const name = next.getAttribute(TIP_NAME);
    if (name) showing = setTimeout(() => show(name), quick ? 0 : SHOW_MS);
  };
  document.addEventListener("pointerover", onOver, true);
  document.addEventListener("pointerdown", hide, true);

  return {
    hide,
    dispose() {
      document.removeEventListener("pointerover", onOver, true);
      document.removeEventListener("pointerdown", hide, true);
      clearTimeout(leaving);
      hide();
      release();
    },
  };
}
