import { Platform } from "react-native";
import { CURVE, MOVE_MS, RAIL_SHIFT } from "./motion";

// 사이드바를 막대로 접으면 펼친 내용이 그 순간 사라져, 빈 판만 줄어드는 것이 끊겨 보인다.
// 접기 직전의 모습을 사본으로 남겨, 판과 함께 밀려나면서 흐려지게 한다.

interface Node {
  readonly children: ArrayLike<Node>;
  readonly style: { cssText: string };
  scrollTop: number;
  querySelector(selector: string): Node | null;
  querySelectorAll(selector: string): ArrayLike<Node>;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  cloneNode(deep: true): Node;
  append(...nodes: Node[]): void;
  remove(): void;
  animate(
    frames: Record<string, string | number>[],
    timing: { duration: number; fill: "forwards" },
  ): { finished: Promise<unknown> };
}
interface GhostGlobals {
  document: { createElement(tag: string): Node; querySelector(selector: string): Node | null };
  matchMedia(query: string): { matches: boolean };
}

const web = Platform.OS === "web" ? (globalThis as unknown as GhostGlobals) : null;
const SHELL = '[data-testid="wide-shell"]';
const SLOT = `${SHELL} [data-testid="leading-region-slot"]`;
const PANEL = '[data-testid="agent-list-panel"]';
const SCROLL = '[data-testid="sidebar-project-workspace-list-scroll"], [data-testid="sidebar-nav-scroll"]';
const GHOST = "data-my-side-ghost";
/** 막대의 폭 */
const NARROW = 40;
const FADE_MS = 130;

export const railGhostCss = `[${GHOST}] ${PANEL} { background: transparent !important; clip-path: none !important; }`;

/** 막대 표시를 달기 전에 부른다. `width`는 펼쳐져 있던 폭이다. */
export function leaveSidebar(width: number): void {
  const shell = web?.document.querySelector(SHELL);
  const slot = web?.document.querySelector(SLOT);
  if (!web || !shell || !slot || width <= NARROW || web.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  shell.querySelector(`[${GHOST}]`)?.remove();
  const ghost = web.document.createElement("div");
  const inside = web.document.createElement("div");
  ghost.setAttribute(GHOST, "");
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("inert", "");
  ghost.style.cssText = `position: absolute; left: 0; top: 0; bottom: 0; width: ${width}px; z-index: 2; overflow: hidden; pointer-events: none;`;
  inside.style.cssText = "display: flex; width: 100%; height: 100%;";
  inside.append(...Array.from(slot.children, (child) => child.cloneNode(true)));
  for (const node of Array.from(inside.querySelectorAll("[id]"))) node.removeAttribute("id");
  const scrolls = Array.from(slot.querySelectorAll(SCROLL), (node) => node.scrollTop);
  ghost.append(inside);
  shell.append(ghost);
  Array.from(inside.querySelectorAll(SCROLL)).forEach((node, i) => {
    if (scrolls[i]) node.scrollTop = scrolls[i] ?? 0;
  });
  // 판의 오른쪽 끝을 따라 잘리되 내용은 막대의 아이콘과 겹치는 자리에 머문다(`motion.ts`의 slideSide와 같은 값).
  const at = CURVE.map((e) => (NARROW - width) * e);
  ghost.animate(at.map((x) => ({ translate: `${x}px 0` })), { duration: MOVE_MS, fill: "forwards" });
  inside.animate(at.map((x, i) => ({ translate: `${-x - RAIL_SHIFT * (CURVE[i] ?? 1)}px 0` })), { duration: MOVE_MS, fill: "forwards" });
  const done = () => ghost.remove();
  inside.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: "forwards" }).finished.then(done, done);
}
