import { NEW_ROW, PROJECT, WORKSPACE } from "./rail-css";
import { TIP_NAME } from "./rail-tips";

// 플러그인이 목록을 통째로 나무 모양으로 바꿨을 때도 막대에서 같은 모습으로 보이게 한다.
// 새로 그리지 않고 플러그인이 그린 줄에 표시만 달아, 누르기와 끌기, 오른쪽 단추 메뉴가 원래대로 움직인다.
// 줄에는 이름표가 없으므로 모양으로 알아본다. 알아볼 수 없는 목록은 건드리지 않고 false를 돌려준다.

/** 막대에서 그대로 줄여 보여 줄 수 있는 목록 */
export const TREE = "data-my-tree";
/** 남길 줄. 값은 head(묶음 머리글) 또는 row(워크스페이스) */
export const TREE_ITEM = "data-my-tree-item";
/** 막대에서 감출 것 */
export const TREE_HIDE = "data-my-tree-hide";
/** 줄 안에서 보일 아이콘이나 상태 표시 */
export const TREE_MARK = "data-my-tree-mark";
/** 상태 표시를 감싼 요소. 표시를 줄 가운데에 놓으려면 이들이 기준이 되면 안 된다. */
export const TREE_PATH = "data-my-tree-path";
/** 지금 보고 있는 줄 */
export const TREE_ON = "data-my-tree-on";
/** 막대에서 점 대신 보일 이름의 첫 글자 */
export const INITIAL = "data-my-initial";

/** 오른쪽에 띄운 묶음 */
export const TREE_OPEN = "data-my-tree-open";
/** 묶음을 띄운 동안 막대에 남겨 두는 사본 */
const TREE_COPY = "data-my-tree-copy";
/** 띄운 묶음을 감싼 요소. transform이 있으면 판이 그 안에 갇힌다. 굴린 자리를 잃으므로 overflow는 바꾸지 않는다. */
const TREE_LIFT = "data-my-tree-lift";

const ATTRIBUTES = [TREE, TREE_ITEM, TREE_HIDE, TREE_MARK, TREE_PATH, TREE_ON];
const BUTTON = '[role="button"]';

export interface TreeElement {
  readonly textContent: string | null;
  readonly parentElement: TreeElement | null;
  readonly children: ArrayLike<TreeElement>;
  readonly style: {
    readonly paddingLeft: string;
    readonly minHeight: string;
    readonly marginBottom: string;
    readonly backgroundColor: string;
    setProperty(name: string, value: string): void;
  };
  readonly isConnected: boolean;
  getBoundingClientRect(): { top: number; height: number };
  cloneNode(deep: true): TreeElement;
  after(node: TreeElement): void;
  remove(): void;
  click(): void;
  closest(selector: string): TreeElement | null;
  contains(node: TreeElement): boolean;
  matches(selector: string): boolean;
  querySelector(selector: string): TreeElement | null;
  querySelectorAll(selector: string): ArrayLike<TreeElement>;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/** 이름 순서대로 겹치지 않는 가장 짧은 표시를 준다. 목록의 순서가 바뀌어도 표시는 그대로다. */
export function initials(names: string[]): Map<string, string> {
  const given = new Map<string, string>();
  const used = new Set<string>();
  for (const name of [...new Set(names)].sort()) {
    const [first = "", ...rest] = Array.from(name.replace(/[^\p{L}\p{N}]/gu, ""));
    const head = first.toUpperCase();
    const label = ["", ...rest].map((next) => head + next).find((option) => !used.has(option)) ?? head;
    used.add(label);
    given.set(name, label);
  }
  return given;
}

/** 값이 null이면 지운다. 같은 값은 다시 쓰지 않는다. */
function put(node: TreeElement, name: string, value: string | null): void {
  if (node.getAttribute(name) === value) return;
  if (value === null) node.removeAttribute(name);
  else node.setAttribute(name, value);
}

const indent = (row: TreeElement) => Number.parseFloat(row.style.paddingLeft) || 0;
/** 줄의 제목이 든 요소. 안에 든 다른 단추의 글자는 세지 않는다. */
function titleOf(row: TreeElement): TreeElement | null {
  return (
    Array.from(row.querySelectorAll("*")).find(
      (node) => node.children.length === 0 && node.textContent?.trim() && node.closest(BUTTON) === row,
    ) ?? null
  );
}

/** 제목과 같은 자리에 있는 상태 표시. 아이콘 칸은 제목 바깥에 있어 걸리지 않는다. */
function statusOf(row: TreeElement, title: TreeElement | null): TreeElement | null {
  for (let up = title?.parentElement ?? null; up && up !== row; up = up.parentElement) {
    const found = Array.from(up.querySelectorAll("[aria-label]:not([role])")).find(
      (node) => !node.textContent?.trim() && node.closest(BUTTON) === row,
    );
    if (found) return found;
  }
  // 하위 대화의 상태는 접기 단추 안에 있다. 단추에는 상태, 개수, 화살표가 차례로 든다.
  const fold = row.querySelector(`${BUTTON}[aria-expanded]`);
  const inner = fold && fold.children.length > 1 ? fold.children[0]?.children[0] : null;
  return inner && !inner.textContent?.trim() ? inner : null;
}

interface Item {
  readonly row: TreeElement;
  readonly head: boolean;
  /** 이 줄이나 그 아래 감춘 줄을 보고 있는지 */
  on: boolean;
}

/** 고른 줄의 바탕색. 마우스가 올라가기만 한 줄과 구별할 때 쓴다. */
let selectedColor = "";

export function markTree(view: TreeElement): boolean {
  const rows = Array.from(view.querySelectorAll(BUTTON)).filter(
    (node) => node.style.minHeight !== "" && node.parentElement?.closest(BUTTON) == null && !node.closest(`[${TREE_OPEN}]`),
  );
  if (rows.length === 0) {
    put(view, TREE, null);
    return false;
  }
  const folds = (row: TreeElement) => row.getAttribute("aria-expanded") !== null;

  const items: Item[] = [];
  const kept = new Set<TreeElement>();
  /** 이 묶음에서 가장 바깥 줄의 들여쓰기 */
  let depth: number | null = null;
  /** 지금 줄이 든, 접고 펼 수 있는 묶음. 그 줄들은 막대에 남기지 않는다. */
  let under: Item | null = null;
  for (const row of rows) {
    // 대화 줄에는 아래 여백이 있고, 묶음의 머리글에는 없다.
    const head = row.style.marginBottom === "";
    if (head) depth = null;
    else depth ??= indent(row);
    // 마우스가 올라간 줄도 바탕이 칠해지므로, 그때는 고른 줄의 색인지 본다.
    const color = row.style.backgroundColor;
    let painted = !/^$|transparent|, 0\)$/.test(color);
    if (row.matches(":hover")) painted = painted && color === selectedColor;
    else if (painted && !head) selectedColor = color;
    if (!head && under) {
      put(row, TREE_ITEM, null);
      if (painted) under.on = true;
    } else if (head || (!folds(row) && indent(row) === depth)) {
      const item = { row, head, on: painted && !head };
      if (head) under = folds(row) ? item : null;
      items.push(item);
      kept.add(row);
    } else {
      put(row, TREE_ITEM, null);
      const owner = items[items.length - 1];
      if (painted && owner && !owner.head) owner.on = true;
    }
  }

  let group: { row: TreeElement; name: string }[] = [];
  const label = () => {
    const labels = initials(group.map(({ name }) => name));
    for (const { row, name } of group) put(row, INITIAL, labels.get(name) || null);
    group = [];
  };
  for (const { row, head, on } of items) {
    const title = titleOf(row);
    const name = title?.textContent?.trim() ?? "";
    let mark: TreeElement | null = null;
    let kind: string | null = null;
    if (head) {
      label();
      put(row, TIP_NAME, row.getAttribute("aria-label") ?? name);
      const [icon] = Array.from(row.children);
      // 아이콘이 없는 묶음은 그 자리에 접기 화살표가 있다. 막대에서는 폴더로 바꿔 그린다.
      const arrow = folds(row) && icon?.querySelector("svg") != null;
      mark = arrow ? null : (icon ?? null);
      kind = "icon";
    } else {
      group.push({ row, name });
      mark = statusOf(row, title);
      // 점 하나는 새 소식이다. 글자를 가리지 않고 귀퉁이에 남긴다.
      kind = mark && !mark.querySelector("svg") && mark.querySelectorAll("*").length <= 1 ? "dot" : "state";
    }
    put(row, TREE_ITEM, head ? "head" : "row");
    put(row, TREE_ON, on ? "" : null);
    for (const node of Array.from(row.querySelectorAll(`[${TREE_MARK}], [${TREE_PATH}]`))) {
      if (node !== mark) put(node, TREE_MARK, null);
      if (!mark || node === mark || !node.contains(mark)) put(node, TREE_PATH, null);
    }
    if (mark) {
      put(mark, TREE_MARK, kind);
      for (let up = mark.parentElement; up && up !== row; up = up.parentElement) put(up, TREE_PATH, "");
    }
  }
  label();

  // 남길 줄이 하나도 없는 가지는 통째로 감춘다. 목록 바깥의 대화창 같은 것은 건드리지 않는다.
  const list = Array.from(kept);
  let root = list[0]?.parentElement ?? null;
  while (root && root !== view && !list.every((row) => root?.contains(row))) root = root.parentElement;
  // 줄이 하나뿐이면 검색 칸까지 들어 있는 상자로 올라간다.
  while (root && root !== view && !root.querySelector("input")) root = root.parentElement;
  const visit = (node: TreeElement) => {
    for (const child of Array.from(node.children)) {
      if (kept.has(child) || child.getAttribute(TREE_OPEN) !== null) put(child, TREE_HIDE, null);
      else if (list.some((row) => child.contains(row))) {
        put(child, TREE_HIDE, null);
        visit(child);
      } else put(child, TREE_HIDE, "");
    }
  };
  if (root) visit(root);
  put(view, TREE, "");
  return true;
}

export function clearTree(view: TreeElement): void {
  for (const name of ATTRIBUTES) {
    for (const node of [view, ...Array.from(view.querySelectorAll(`[${name}]`))]) node.removeAttribute(name);
  }
}

/** 기본 보기에서 묶음을 가르는 줄. 고정 묶음의 머리글은 막대에 보이지 않지만 경계가 된다. */
const PINNED = '[data-testid^="sidebar-pinned-section-header"]';
const HOME = '[data-testid="agent-list-panel"]';
/** 묶음 하나로 볼 수 없는, 목록 전체를 담은 상자에 든 것 */
const WHOLE = 'input, [data-testid="sidebar-workspaces-section-header"], [data-testid="sidebar-footer"]';

interface Kind {
  /** 목록을 담은 요소 */
  readonly root: TreeElement;
  readonly item: string;
  readonly head: string;
}
function kindOf(node: TreeElement): Kind | null {
  const tree = node.closest(`[${TREE}]`);
  if (tree) return { root: tree, item: `[${TREE_ITEM}]`, head: `[${TREE_ITEM}="head"]` };
  const root = node.closest(HOME);
  return root && { root, item: `${PROJECT}, ${WORKSPACE}, ${NEW_ROW}, ${PINNED}`, head: `${PROJECT}, ${PINNED}` };
}

/** 누른 줄이 든 묶음의 머리글. 접고 펼 수 있는 묶음에 들지 않은 줄이면 null */
export function headOf(target: TreeElement): TreeElement | null {
  const kind = kindOf(target);
  const item = kind && target.closest(kind.item);
  if (!item) return null;
  const items = Array.from(kind.root.querySelectorAll(kind.item));
  const before = items.slice(0, items.indexOf(item) + 1).reverse();
  const head = before.find((node) => node.matches(kind.head));
  return head && !head.matches(PINNED) && head.getAttribute("aria-expanded") !== null ? head : null;
}

export interface Section {
  readonly element: TreeElement;
  readonly head: TreeElement;
  readonly copy: TreeElement;
  close(): void;
}

/** 묶음을 하위 줄까지 원래 모습으로 막대 오른쪽에 띄운다. 막대에는 사본이 남아 다른 줄이 밀리지 않는다. */
export function openSection(head: TreeElement, viewport: number): Section | null {
  const kind = kindOf(head);
  if (!kind) return null;
  const { root } = kind;
  const items = Array.from(root.querySelectorAll(kind.item));
  const after = items.slice(items.indexOf(head) + 1);
  const end = after.findIndex((item) => item.matches(kind.head));
  const own = new Set([head, ...(end < 0 ? after : after.slice(0, end))]);
  let element: TreeElement = head;
  for (let up = head.parentElement; up && up !== root && !up.querySelector(WHOLE); up = up.parentElement) {
    if (!Array.from(up.querySelectorAll(kind.item)).every((item) => own.has(item))) break;
    element = up;
    // 기본 보기의 프로젝트는 여기까지다. 바깥은 끌어 옮길 때 쓰는 상자다.
    if (up.getAttribute("role") === "group") break;
  }
  // 머리글 말고는 아무 줄도 없으면 띄울 것이 없다.
  const rows = Array.from(element.querySelectorAll(`${BUTTON}, ${NEW_ROW}`)).filter(
    (node) => node.matches(`${WORKSPACE}, ${NEW_ROW}`) || node.style.marginBottom !== "",
  );
  if (rows.length === 0) return null;

  const { top } = head.getBoundingClientRect();
  const copy = element.cloneNode(true);
  copy.setAttribute(TREE_COPY, "");
  // 누를 때 칠해진 마우스 강조색이 사본에 남으면 고른 줄로 보인다.
  for (const row of Array.from(copy.querySelectorAll(`[${TREE_ITEM}]:not([${TREE_ON}])`))) {
    row.style.setProperty("background-color", "");
  }
  for (const node of Array.from(copy.querySelectorAll("[data-my-tip-anchor]"))) node.removeAttribute("data-my-tip-anchor");
  for (const name of [...ATTRIBUTES, INITIAL, TIP_NAME]) {
    for (const node of Array.from(element.querySelectorAll(`[${name}]`))) node.removeAttribute(name);
  }
  element.after(copy);
  element.setAttribute(TREE_OPEN, "");
  const lifted: TreeElement[] = [];
  for (let up = element.parentElement; up && up !== root.parentElement; up = up.parentElement) {
    up.setAttribute(TREE_LIFT, "");
    lifted.push(up);
  }
  const { height } = element.getBoundingClientRect();
  element.style.setProperty("--my-tree-top", `${Math.max(8, Math.min(top - 6, viewport - height - 12))}px`);
  return {
    element,
    head,
    copy,
    close() {
      copy.remove();
      element.removeAttribute(TREE_OPEN);
      for (const node of lifted) node.removeAttribute(TREE_LIFT);
    },
  };
}

const FOLDER = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>',
)}")`;

/** `at`은 막대 안의 선택자로 바꾸고, `face`는 옆에 띄우는 판의 모양이다. */
export function treeCss(at: (...selectors: string[]) => string, radius: number, left: number, face: string): string[] {
  const item = `[${TREE}] [${TREE_ITEM}]`;
  const row = `[${TREE}] [${TREE_ITEM}="row"]`;
  const middle = "position: absolute !important; left: 50%; top: 50%; translate: -50% -50%; margin: 0 !important;";
  return [
    `${at(`[${TREE_OPEN}]`)} { position: fixed !important; left: ${left}px !important; top: var(--my-tree-top, 0px); z-index: 1; width: 300px !important; max-height: min(70vh, 640px); margin: 0 !important; padding: 0 !important; border: 6px solid transparent !important; overflow: hidden auto; scrollbar-width: thin; ${face} }`,
    `${at(`[${TREE_LIFT}]`)} { transform: none !important; }`,
    // 검색 칸이 빠진 만큼은 위쪽 단추 아래의 여백(--my-head)이 메운다.
    `${at(`[${TREE}]`)} { margin-top: -4px; }`,
    // 고정한 줄은 펼쳤을 때의 여백만큼 왼쪽으로 당겨져 있다.
    `${at(`[${TREE}] div[style*="margin-left: -"]:not([${TREE_OPEN}] *)`)} { margin-left: 0 !important; }`,
    `${at(`[${TREE}] [${TREE_HIDE}]`)} { display: none !important; }`,
    `${at(item)} { position: relative; box-sizing: border-box; height: 32px; min-height: 0 !important; margin-left: -3px !important; margin-right: -4px !important; padding: 0 !important; border-radius: ${radius}px !important; overflow: hidden; }`,
    // 상태 표시가 줄 안의 접기 단추일 때도 있다. 막대에서는 어디를 눌러도 그 줄을 누른 것이다.
    `${at(`${item} *`)} { pointer-events: none !important; }`,
    `${at(`${item} > :not([${TREE_MARK}], [${TREE_PATH}], [data-my-state])`)} { display: none !important; }`,
    `${at(`${item} [${TREE_PATH}]`)} { position: static !important; visibility: hidden; }`,
    `${at(`${item} [${TREE_MARK}]`)} { ${middle} visibility: visible; }`,
    `${at(`${item} [${TREE_MARK}="dot"]`)} { left: calc(50% + 10px); top: calc(50% - 7px); }`,
    `${at(`[${TREE}] [${TREE_ITEM}="head"]:not(:has(> [${TREE_MARK}]))::before`)} { content: ""; ${middle} width: 16px; height: 16px; background: var(--colors-foreground-muted); -webkit-mask: ${FOLDER} center / contain no-repeat; mask: ${FOLDER} center / contain no-repeat; }`,
    `${at(`${row}[${INITIAL}]:not(:has([${TREE_MARK}="state"]))::before`)} { content: attr(${INITIAL}); ${middle} font: 500 12px/20px var(--fontFamily-ui, system-ui); color: var(--colors-foreground-muted); }`,
    `${at(`${item}[${TREE_ON}]`)} { opacity: 1 !important; background-color: var(--md-secondary-container) !important; }`,
    `${at(`${row}[${TREE_ON}]::before`)} { color: var(--colors-foreground) !important; }`,
  ];
}
