import { Platform } from "react-native";

// 요소마다 다른 CSS 변수. 요소의 `style`에 적으면 앱의 `[style*=…]` 규칙 때문에 그 안쪽을 모두 다시 계산한다.
// 대화를 품은 요소라면 수천 개다. 그래서 요소에는 번호만 달고, 값은 그 번호의 규칙에 적는다.

interface Node {
  readonly isConnected: boolean;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
interface Rule {
  readonly style: { getPropertyValue(name: string): string; setProperty(name: string, value: string): void };
}
interface Sheet {
  readonly cssRules: ArrayLike<Rule>;
  insertRule(rule: string, index: number): number;
  deleteRule(index: number): void;
}
interface VarsGlobals {
  document: {
    createElement(tag: "style"): { readonly sheet: Sheet | null; remove(): void };
    head: { append(node: unknown): void };
  };
}

export interface Vars {
  /** 이미 같은 값이면 아무것도 하지 않는다. */
  set(node: Node, name: string, value: string): void;
  dispose(): void;
}

const web = Platform.OS === "web" ? (globalThis as unknown as VarsGlobals) : null;

/** `attribute`는 번호를 다는 속성이다. 한 요소에 여러 곳에서 값을 줄 수 있어 쓰는 곳마다 다르게 정한다. */
export function createVars(attribute: string): Vars {
  if (!web) return { set() {}, dispose() {} };
  const { document } = web;
  let style: ReturnType<typeof document.createElement> | null = null;
  let count = 0;
  /** 규칙은 스타일시트에 이 순서대로 들어 있다. */
  let nodes: Node[] = [];

  /** 화면에서 사라진 요소의 규칙을 지운다. */
  const prune = (sheet: Sheet) => {
    for (let i = nodes.length - 1; i >= 0; i--) if (!nodes[i]?.isConnected) sheet.deleteRule(i);
    nodes = nodes.filter((node) => node.isConnected);
  };
  return {
    set(node, name, value) {
      if (!style) {
        style = document.createElement("style");
        document.head.append(style);
      }
      const { sheet } = style;
      if (!sheet) return;
      let index = nodes.indexOf(node);
      if (index < 0) {
        prune(sheet);
        index = nodes.push(node) - 1;
        sheet.insertRule(`[${attribute}="${++count}"] {}`, index);
        node.setAttribute(attribute, String(count));
      }
      const rule = sheet.cssRules[index];
      if (rule && rule.style.getPropertyValue(name) !== value) rule.style.setProperty(name, value);
    },
    dispose() {
      for (const node of nodes) node.removeAttribute(attribute);
      nodes = [];
      style?.remove();
      style = null;
    },
  };
}
