import { Platform } from "react-native";
import { CARD_ATTRIBUTE, SETTINGS_PANE, USAGE_DIALOG } from "./material-css";

// CSS만으로 할 수 없는 두 가지: 누른 자리에서 퍼지는 물결, 이름 없는 카드 찾기.

interface Node {
  readonly offsetWidth: number;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  closest?(selector: string): Node | null;
  querySelectorAll(selector: string): ArrayLike<Node>;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  animate(frames: Record<string, string>[], timing: { duration: number; easing: string }): void;
}
interface Press {
  readonly target: Node;
  readonly clientX: number;
  readonly clientY: number;
  readonly button: number;
}
interface TouchGlobals {
  document: {
    querySelectorAll(selector: string): ArrayLike<Node>;
    addEventListener(type: "pointerdown" | "click", listener: (event: Press) => void, capture: true): void;
    removeEventListener(type: "pointerdown" | "click", listener: (event: Press) => void, capture: true): void;
  };
  getComputedStyle(node: Node): { borderTopWidth: string; borderTopLeftRadius: string };
  matchMedia(query: string): { matches: boolean };
  requestAnimationFrame(callback: () => void): number;
}

const web = Platform.OS === "web" ? (globalThis as unknown as TouchGlobals) : null;
const PRESSABLE = '[role="button"], [role="menuitem"], [role="option"], [role="tab"], [data-my-more]';
/** 이보다 크면 누르는 단추가 아니라 화면을 덮는 배경이다. */
const MAX_WIDTH = 900;
/** 누른 뒤 새 화면이 그려지기를 기다리는 시간 */
const FOLLOW_MS = 600;
const CARD_MIN_WIDTH = 300;
const CARD_CANDIDATES = [SETTINGS_PANE, USAGE_DIALOG]
  .map((area) => `${area} div:not([${CARD_ATTRIBUTE}], [role], [role="button"] *)`)
  .join(", ");

export const touchCss = `@property --my-ripple { syntax: "<length>"; inherits: false; initial-value: 0px; }
  @property --my-ink { syntax: "<percentage>"; inherits: false; initial-value: 0%; }`;

export interface Touch {
  update(enabled: boolean): void;
  dispose(): void;
}

export function createTouch(): Touch {
  if (!web) return { update() {}, dispose() {} };
  const { document } = web;
  let enabled = false;

  const onPress = (event: Press) => {
    if (!enabled || event.button !== 0) return;
    const node = event.target.closest?.(PRESSABLE);
    if (!node || node.offsetWidth > MAX_WIDTH || web.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = node.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
    // 요소를 더하지 않고 배경 그림만 잠깐 움직이므로 앱이 그리는 것과 부딪치지 않는다.
    const backgroundImage = `radial-gradient(circle at ${x}px ${y}px, color-mix(in srgb, var(--my-press, var(--colors-foreground)) var(--my-ink), transparent) var(--my-ripple), transparent calc(var(--my-ripple) + 1px))`;
    node.animate(
      [
        { backgroundImage, "--my-ripple": "0px", "--my-ink": "14%" },
        { backgroundImage, "--my-ripple": `${reach}px`, "--my-ink": "10%", offset: "0.6" },
        { backgroundImage, "--my-ripple": `${reach}px`, "--my-ink": "0%" },
      ],
      { duration: 450, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
  };

  /** 카드에는 이름이 없어 모양(테두리와 모서리가 있는 넓은 판)으로 찾는다. */
  const markCards = () => {
    if (document.querySelectorAll(`${SETTINGS_PANE}, ${USAGE_DIALOG}`).length === 0) return;
    for (const node of Array.from(document.querySelectorAll(CARD_CANDIDATES))) {
      if (node.offsetWidth < CARD_MIN_WIDTH) continue;
      const { borderTopWidth, borderTopLeftRadius } = web.getComputedStyle(node);
      if (borderTopWidth !== "0px" && borderTopLeftRadius !== "0px") node.setAttribute(CARD_ATTRIBUTE, "");
    }
  };
  let until = 0;
  const follow = () => {
    if (!enabled || Date.now() > until) {
      until = 0;
      return;
    }
    markCards();
    web.requestAnimationFrame(follow);
  };
  const onClick = () => {
    if (!enabled) return;
    const idle = until === 0;
    until = Date.now() + FOLLOW_MS;
    if (idle) follow();
  };
  document.addEventListener("pointerdown", onPress, true);
  document.addEventListener("click", onClick, true);

  return {
    update(next) {
      enabled = next;
      if (enabled) markCards();
    },
    dispose() {
      enabled = false;
      document.removeEventListener("pointerdown", onPress, true);
      document.removeEventListener("click", onClick, true);
      for (const node of Array.from(document.querySelectorAll(`[${CARD_ATTRIBUTE}]`))) node.removeAttribute(CARD_ATTRIBUTE);
    },
  };
}
