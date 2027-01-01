import { Platform } from "react-native";
import { type Target, targetOf } from "./marks-target";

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
  document: { documentElement: Node; querySelector(selector: string): Node | null; querySelectorAll(selector: string): ArrayLike<Node> };
  MutationObserver: new (listener: (changes: Change[]) => void) => {
    observe(node: Node, options: { childList: true; subtree: true; attributes: true; attributeFilter: string[] }): void;
    disconnect(): void;
  };
}

const web = Platform.OS === "web" ? (globalThis as unknown as MarkGlobals) : null;
/** `:has()` 안에 쓰인 것. 이와 상관없는 요소가 들고 나는 것은 지나친다. */
const RELEVANT = "[data-testid], [data-my-more], [data-prompt-text], input, svg, img";
/** 답변 본문. 받는 동안 복사 단추의 그림이 쉴 새 없이 들고 나지만, 본문의 그림을 찾는 조건은 없다. */
const ANSWER = '[data-testid="assistant-message"]';
/**
 * 움직이는 동안만 세워 두는 사본(`motion.ts`, `chat-ghost.ts`, `rail-ghost.ts`). 표시까지 베껴 오므로 다시 볼 것이 없다.
 * 이것이 들고 날 때마다 화면을 뒤지면 움직임 한 번에 서너 번을 헛되이 찾는다.
 */
const GHOSTS = "[data-my-chat-ghost], [data-my-side-ghost], [data-my-explorer-ghost], [data-my-ghost], [data-my-band]";
/** `:has()` 안에 쓰인 속성. 숨은 화면은 `aria-hidden`과 `style`이 함께 바뀌므로 앞의 것만 본다. */
const ATTRIBUTES = ["data-testid", "aria-hidden", "aria-selected", "data-my-behind", "data-my-backdrop", "data-my-archived", "data-my-pending"];

/**
 * 글 편집기의 안쪽. 편집기는 여기에 속성만 달려도 내용을 다시 그린다. 그러면 표시를 또 달게 되어,
 * `/명령` 칩처럼 표시할 것이 생기는 순간 서로 끝없이 되풀이하며 화면이 멈춘다.
 */
const EDITOR = '[contenteditable="true"]';

export interface Marks {
  /** 스타일시트의 `:has(조건)`을 표시 속성으로 바꾼다. */
  compile(css: string): string;
  update(enabled: boolean): void;
  /** 조건과 관계있는 것이 들고 날 때마다 커진다. 화면을 다시 뒤질 필요가 있는지 아는 데 쓴다. */
  version(): number;
  dispose(): void;
}

/** `:has(` 뒤의 짝이 맞는 괄호까지 읽어 바꾼다. */
export function replaceHas(css: string, name: (condition: string, target: Target) => string): string {
  const open = ":has(";
  let out = "";
  let at = 0;
  for (let start = css.indexOf(open); start >= 0; start = css.indexOf(open, at)) {
    let end = start + open.length;
    for (let depth = 1; depth > 0 && end < css.length; end++) {
      if (css[end] === "(") depth++;
      else if (css[end] === ")") depth--;
    }
    out += `${css.slice(at, start)}[${name(css.slice(start + open.length, end - 1), targetOf(css, start, end))}]`;
    at = end;
  }
  return out + css.slice(at);
}

/** 괄호 밖에서 `mark`가 처음 나오는 자리. 없으면 끝 */
function outside(text: string, mark: RegExp, from: number): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const char = text.charAt(i);
    if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (depth === 0 && mark.test(char)) return i;
  }
  return text.length;
}
const gap = (selector: string) => outside(selector, /\s/, 0);
/** 괄호 밖의 쉼표로 나눈다. */
function alternatives(condition: string): string[] {
  const parts: string[] = [];
  for (let at = 0; at < condition.length; ) {
    const end = outside(condition, /,/, at);
    parts.push(condition.slice(at, end).trim());
    at = end + 1;
  }
  return parts;
}

/**
 * 조건을 만족하는 요소를 찾는 함수. `:has()`로 화면 전체를 훑으면 느려서, 안쪽 요소를 먼저 찾고 거슬러 올라간다.
 * 모양이 복잡한 조건은 맨 끝 요소가 있을 때만 `:has()`로 찾는다.
 * `areas`는 찾는 요소가 모두 그 안에 있는 것들이다. 비어 있으면 화면 전체에서 찾는다.
 */
type Find = (areas: string[]) => Set<Node>;
function finder(condition: string, all: (selector: string) => Node[]): Find {
  // 쉼표로 묶은 조건 가운데 단순하지 않은 것이 있으면 하나씩 찾아 합친다.
  const parts = alternatives(condition);
  if (parts.length > 1 && parts.some((part) => /\S\s+\S/.test(part.replace(/\[[^\]]*\]/g, "[]")))) {
    const finds = parts.map((part) => finder(part, all));
    return (areas) => new Set(finds.flatMap((find) => Array.from(find(areas))));
  }
  const [, relation = "", inner = condition] = /^([>+])\s*(.*)$/s.exec(condition) ?? [];
  // 대괄호와 괄호 안의 글자는 구분자로 보지 않는다.
  const bare = inner.replace(/\[[^\]]*\]/g, "[]").replace(/\([^()]*\)/g, "()");
  const siblings = /^\S+( \+ \S+)*$/.test(bare) && !bare.includes("*");
  if (relation === "" && !/[^,] /.test(bare)) {
    return (areas) => {
      const found = new Set<Node>();
      const inside = areas.flatMap((area) => alternatives(inner).map((part) => `${area} ${part}`)).join(", ");
      for (const node of all(inside || inner)) {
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
  if (relation === "+" && /^[^\s,]+ [^\s,]+$/.test(bare)) {
    const at = gap(inner);
    const beside = inner.slice(0, at);
    const deep = inner.slice(at).trim();
    return () => {
      const found = new Set<Node>();
      for (const node of all(deep)) {
        for (let up = node.parentElement; up; up = up.parentElement) {
          if (up.previousElementSibling && up.matches?.(beside)) found.add(up.previousElementSibling);
        }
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

interface Use {
  readonly name: string;
  readonly target: Target;
  nodes: Set<Node>;
}

/** `onChange`는 표시를 고친 뒤, 화면이 그려지기 전에 불린다. */
export function createMarks(onChange: () => void): Marks {
  if (!web) return { compile: (css) => css, update() {}, version: () => 0, dispose() {} };
  const { document } = web;
  let enabled = false;
  /** 조건마다 그 조건을 만족하는 요소를 찾는 함수와, 겨누는 요소별 속성 이름과 지금 표시된 요소 */
  let marks = new Map<string, { find: Find; uses: Map<string, Use> }>();
  const all = (selector: string) => Array.from(document.querySelectorAll(selector));

  const fits = (node: Node, { root, own, within }: Target) => {
    if (root || node === document.documentElement) return root && node === document.documentElement;
    return (!own || !!node.matches?.(own)) && (!within || !!node.parentElement?.closest?.(within));
  };
  let version = 0;
  const refresh = () => {
    version++;
    const present = new Map<string, boolean>();
    const has = (selector: string) => {
      if (!selector) return true;
      const known = present.get(selector) ?? document.querySelector(selector) !== null;
      present.set(selector, known);
      return known;
    };
    for (const [condition, { find, uses }] of marks) {
      // 겨누는 요소나 그것을 감싼 것이 화면에 없으면 찾을 것도 없다. 첨부나 설정에 쓰는 조건은 거의 늘 이렇다.
      const possible = ({ target: { root, own, within } }: Use) => root || (has(own) && has(within));
      const wanted = Array.from(uses.values()).filter(possible);
      const areas = wanted.map(({ target }) => target.within);
      const owns = wanted.map(({ target }) => target.own);
      // 겨누는 요소에 이름표가 있으면 그것들만 직접 물어보는 편이 빠르다.
      const found =
        wanted.length === 0 ? []
        : owns.every(Boolean) ? all(owns.join(", ")).filter((node) => node.matches?.(`:has(${condition})`))
        : Array.from(find(areas.every(Boolean) ? areas : []));
      for (const use of uses.values()) {
        const nodes = new Set(possible(use) ? found.filter((node) => fits(node, use.target)) : []);
        for (const node of use.nodes) if (!nodes.has(node)) node.removeAttribute(use.name);
        for (const node of nodes) if (!use.nodes.has(node) && !node.parentElement?.closest?.(EDITOR)) node.setAttribute(use.name, "");
        use.nodes = nodes;
      }
    }
    onChange();
  };
  const clear = () => {
    for (const { uses } of marks.values()) {
      for (const { name, nodes } of uses.values()) {
        for (const node of nodes) node.removeAttribute(name);
        nodes.clear();
      }
    }
  };
  const relevant = (nodes: ArrayLike<Node>, selector: string) =>
    Array.from(nodes).some((node) => !node.matches?.(GHOSTS) && (node.matches?.(selector) || node.querySelector?.(selector)));
  const observer = new web.MutationObserver((changes) => {
    const matters = ({ type, target, addedNodes, removedNodes }: Change) => {
      if (target.closest?.(EDITOR)) return false;
      if (type === "attributes") return true;
      const selector = target.closest?.(ANSWER) ? "[data-testid]" : RELEVANT;
      return relevant(addedNodes, selector) || relevant(removedNodes, selector);
    };
    if (changes.some(matters)) refresh();
  });

  return {
    compile(css) {
      clear();
      marks = new Map();
      let count = 0;
      const compiled = replaceHas(css, (condition, target) => {
        // 맨 바깥 요소는 조건에 맞는 것이 화면에 하나라도 있는지만 보면 된다.
        const simple = target.root && !/(^|,)\s*[>+~]/.test(condition);
        const id = simple ? `:root ${condition}` : condition;
        const find = () => new Set(document.querySelector(condition) ? [document.documentElement] : []);
        const mark = marks.get(id) ?? { find: simple ? find : finder(condition, all), uses: new Map<string, Use>() };
        marks.set(id, mark);
        const key = `${target.root}|${target.own}|${target.within}`;
        const use = mark.uses.get(key) ?? { name: `data-my-has-${count++}`, target, nodes: new Set<Node>() };
        mark.uses.set(key, use);
        return use.name;
      });
      if (enabled) refresh();
      return compiled;
    },
    version: () => version,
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
