import { Platform } from "react-native";

// `:has()`는 화면 어디에 요소 하나만 더해져도 브라우저가 스타일을 전부 다시 계산하게 만든다.
// 규칙은 `:has()`로 쓰되, 넣기 직전에 표시 속성으로 바꾸고 그 표시를 여기서 단다.
// MutationObserver는 화면이 그려지기 전에 불리므로 표시가 늦어 깜빡이는 일은 없다.

interface Node {
  readonly parentElement: Node | null;
  readonly previousElementSibling: Node | null;
  matches?(selector: string): boolean;
  closest?(selector: string): Node | null;
  querySelector?(selector: string): Node | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}
interface Change {
  readonly type: string;
  readonly target: Node;
  readonly addedNodes: ArrayLike<Node>;
  readonly removedNodes: ArrayLike<Node>;
}
interface MarkGlobals {
  document: { documentElement: Node; querySelectorAll(selector: string): ArrayLike<Node> };
  MutationObserver: new (listener: (changes: Change[]) => void) => {
    observe(node: Node, options: { childList: true; subtree: true; attributes: true; attributeFilter: string[] }): void;
    disconnect(): void;
  };
}

const web = Platform.OS === "web" ? (globalThis as unknown as MarkGlobals) : null;
/** `:has()` 안에 쓰인 것. 이와 상관없는 요소가 들고 나는 것은 지나친다. */
const RELEVANT = "[data-testid], [data-my-more], [data-prompt-text], input, svg, img";
/** `:has()` 안에 쓰인 속성. 숨은 화면은 `aria-hidden`과 `style`이 함께 바뀌므로 앞의 것만 본다. */
const ATTRIBUTES = ["data-testid", "aria-hidden", "aria-selected", "data-my-behind", "data-my-backdrop"];

/**
 * 글 편집기의 안쪽. 편집기는 여기에 속성만 달려도 내용을 다시 그린다. 그러면 표시를 또 달게 되어,
 * `/명령` 칩처럼 표시할 것이 생기는 순간 서로 끝없이 되풀이하며 화면이 멈춘다.
 */
const EDITOR = '[contenteditable="true"]';

export interface Marks {
  /** 스타일시트의 `:has(조건)`을 표시 속성으로 바꾼다. */
  compile(css: string): string;
  update(enabled: boolean): void;
  dispose(): void;
}

/** `:has(` 뒤의 짝이 맞는 괄호까지 읽어 바꾼다. */
export function replaceHas(css: string, name: (condition: string) => string): string {
  const open = ":has(";
  let out = "";
  let at = 0;
  for (let start = css.indexOf(open); start >= 0; start = css.indexOf(open, at)) {
    let end = start + open.length;
    for (let depth = 1; depth > 0 && end < css.length; end++) {
      if (css[end] === "(") depth++;
      else if (css[end] === ")") depth--;
    }
    out += `${css.slice(at, start)}[${name(css.slice(start + open.length, end - 1))}]`;
    at = end;
  }
  return out + css.slice(at);
}

/**
 * 조건을 만족하는 요소를 찾는 함수. `:has()`로 화면 전체를 훑으면 느려서, 안쪽 요소를 먼저 찾고 거슬러 올라간다.
 * 모양이 복잡한 조건은 맨 끝 요소가 있을 때만 `:has()`로 찾는다.
 */
function finder(condition: string, all: (selector: string) => Node[]): () => Set<Node> {
  const [, relation = "", inner = condition] = /^([>+])\s*(.*)$/s.exec(condition) ?? [];
  // 대괄호와 괄호 안의 글자는 구분자로 보지 않는다.
  const bare = inner.replace(/\[[^\]]*\]/g, "[]").replace(/\([^()]*\)/g, "()");
  const siblings = /^\S+( \+ \S+)*$/.test(bare) && !bare.includes("*");
  if (relation === "" && !/[^,] /.test(bare)) {
    return () => {
      const found = new Set<Node>();
      for (const node of all(inner)) {
        for (let up = node.parentElement; up && !found.has(up); up = up.parentElement) found.add(up);
      }
      return found;
    };
  }
  if (relation === ">" && siblings) {
    return () => new Set(all(inner).flatMap((node) => node.parentElement ?? []));
  }
  if (relation === ">" && /^\S+( > \S+)+$/.test(bare)) {
    const steps = bare.split(" > ").length;
    return () => {
      const found = new Set<Node>();
      for (const node of all(inner)) {
        let up: Node | null = node;
        for (let i = 0; i < steps; i++) up = up?.parentElement ?? null;
        if (up) found.add(up);
      }
      return found;
    };
  }
  if (relation === "+" && siblings) {
    const steps = bare.split(" + ").length;
    return () => {
      const found = new Set<Node>();
      for (const node of all(inner)) {
        let before: Node | null = node;
        for (let i = 0; i < steps; i++) before = before?.previousElementSibling ?? null;
        if (before) found.add(before);
      }
      return found;
    };
  }
  const last = /(\S*\[[^\]]*\]|\S+)$/.exec(inner)?.[0] ?? "*";
  return () => new Set(all(last).length > 0 ? all(`:has(${condition})`) : []);
}

/** `onChange`는 표시를 고친 뒤, 화면이 그려지기 전에 불린다. */
export function createMarks(onChange: () => void): Marks {
  if (!web) return { compile: (css) => css, update() {}, dispose() {} };
  const { document } = web;
  let enabled = false;
  /** 조건마다 속성 이름과 지금 표시된 요소 */
  let marks = new Map<string, { name: string; nodes: Set<Node>; find: () => Set<Node> }>();
  const all = (selector: string) => Array.from(document.querySelectorAll(selector));

  const refresh = () => {
    for (const mark of marks.values()) {
      const nodes = mark.find();
      for (const node of mark.nodes) if (!nodes.has(node)) node.removeAttribute(mark.name);
      for (const node of nodes) if (!mark.nodes.has(node) && !node.parentElement?.closest?.(EDITOR)) node.setAttribute(mark.name, "");
      mark.nodes = nodes;
    }
    onChange();
  };
  const clear = () => {
    for (const { name, nodes } of marks.values()) {
      for (const node of nodes) node.removeAttribute(name);
      nodes.clear();
    }
  };
  const relevant = (nodes: ArrayLike<Node>) =>
    Array.from(nodes).some((node) => node.matches?.(RELEVANT) || node.querySelector?.(RELEVANT));
  const observer = new web.MutationObserver((changes) => {
    const matters = (change: Change) =>
      !change.target.closest?.(EDITOR) &&
      (change.type === "attributes" || relevant(change.addedNodes) || relevant(change.removedNodes));
    if (changes.some(matters)) refresh();
  });

  return {
    compile(css) {
      clear();
      marks = new Map();
      const compiled = replaceHas(css, (condition) => {
        const known = marks.get(condition);
        if (known) return known.name;
        const name = `data-my-has-${marks.size}`;
        marks.set(condition, { name, nodes: new Set(), find: finder(condition, all) });
        return name;
      });
      if (enabled) refresh();
      return compiled;
    },
    update(next) {
      if (enabled === next) return;
      enabled = next;
      if (enabled) {
        refresh();
        observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ATTRIBUTES });
      } else {
        observer.disconnect();
        clear();
      }
    },
    dispose() {
      enabled = false;
      observer.disconnect();
      clear();
    },
  };
}
