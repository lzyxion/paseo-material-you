import { ring } from "./loader-css";
import { LOOSE, NEW_ROW, PROJECT, WORKSPACE } from "./rail-css";
import { TREE, TREE_ITEM, TREE_OPEN, type TreeElement } from "./rail-tree";
import { looseStatuses, projectOf, type Status, statusesOf, statusOf } from "./workspace-states";

// 막대에는 프로젝트 아이콘만 남으므로, 그 안의 상태를 아이콘에 모아 보인다.
// 하는 중인 일은 아이콘을 두른 고리로, 나를 기다리는 일은 귀퉁이의 점으로 나누어, 함께 있어도 둘 다 보이게 한다.

/** 머리글에 붙이는 표시. 고리와 점은 속성으로 고른다. */
export const STATE = "data-my-state";
const RING = "data-my-ring";
const DOT = "data-my-dot";
/** 지금 보고 있는 워크스페이스가 든 프로젝트 */
export const HERE = "data-my-here";

const SIZE = 28;
const DOT_SIZE = 7;
const BUCKET = /^(?:workspace|project)-status-indicator-(.+)$/;

interface StateGlobals {
  document: { createElement(tag: "span"): TreeElement };
  location: { pathname: string };
}
interface Host extends TreeElement {
  append(node: TreeElement): void;
}

function put(node: TreeElement, name: string, value: string | null): void {
  if (node.getAttribute(name) === value) return;
  if (value === null) node.removeAttribute(name);
  else node.setAttribute(name, value);
}

/** 줄이나 머리글에 Paseo가 그린 상태 */
function drawnStatus(node: TreeElement): Status | null {
  const mark = node.querySelector('[data-testid^="workspace-status-indicator-"], [data-testid^="project-status-indicator-"]');
  return (BUCKET.exec(mark?.getAttribute("data-testid") ?? "")?.[1] as Status | undefined) ?? null;
}

function show(web: StateGlobals, head: TreeElement, statuses: (Status | null)[]): void {
  const has = (status: Status) => statuses.includes(status);
  const around = has("running") ? "running" : has("waiting") ? "waiting" : null;
  const dot = has("needs_input") ? "ask" : has("failed") ? "failed" : has("attention") ? "new" : null;
  let badge = head.querySelector(`[${STATE}]`);
  if (!badge) {
    if (!around && !dot) return;
    badge = web.document.createElement("span");
    badge.setAttribute(STATE, "");
    badge.setAttribute("aria-hidden", "true");
    (head as Host).append(badge);
  }
  put(badge, RING, around);
  put(badge, DOT, dot);
}

/** 막대의 머리글마다 그 묶음의 상태를 단다. */
export function markStates(web: StateGlobals, panel: TreeElement): void {
  const outside = (node: TreeElement) => !node.closest(`[${TREE_OPEN}]`);

  const items = Array.from(panel.querySelectorAll(`${PROJECT}, ${WORKSPACE}, ${NEW_ROW}`)).filter(outside);
  const selected = items.some((item) => item.getAttribute("aria-selected") === "true");
  const current = decodeURIComponent(/\/workspace\/([^/?]+)/.exec(web.location.pathname)?.[1] ?? "");
  const viewed = current ? projectOf(current) : null;
  const currentProject = selected ? null : viewed;
  const groups: { head: TreeElement; rows: TreeElement[] }[] = [];
  for (const item of items) {
    if (item.matches(PROJECT)) groups.push({ head: item, rows: [] });
    else groups[groups.length - 1]?.rows.push(item);
  }
  for (const { head, rows } of groups) {
    const name = head.closest('[role="group"]')?.getAttribute("aria-label") ?? null;
    const folded = head.getAttribute("aria-expanded") === "false";
    const here = rows.some((row) => row.getAttribute("aria-selected") === "true");
    put(head, HERE, here || (folded && name !== null && name === currentProject) ? "" : null);
    // 상태별로 묶었을 때는 머리글이 곧 상태다.
    if (head.matches('[data-testid^="sidebar-status-group-"]')) continue;
    // 접힌 프로젝트에는 Paseo가 가장 급한 상태 하나만 단다. 나머지는 받아 둔 목록에서 채운다.
    const own = drawnStatus(head);
    show(web, head, folded ? [own, ...(own && name ? statusesOf(name) : [])] : rows.map(drawnStatus));
  }

  // 묶음 없이 놓인 줄은 막대에 그대로 남으므로 줄마다 단다. 프로젝트가 없는 줄은 Paseo가 아이콘 자리에 상태를 그린다.
  for (const row of Array.from(panel.querySelectorAll(LOOSE)).filter(outside)) {
    if (!row.querySelector('[data-testid^="sidebar-row-project-icon-"]')) continue;
    show(web, row, [statusOf(row.getAttribute("data-testid")?.split(":").pop() ?? "")]);
  }

  // 나무 목록의 줄에는 상태를 알아볼 이름표가 없어 받아 둔 목록만 쓴다.
  for (const head of Array.from(panel.querySelectorAll(`[${TREE}] [${TREE_ITEM}="head"][aria-expanded]`)).filter(outside)) {
    const name = head.getAttribute("aria-label") ?? "";
    const known = statusesOf(name);
    // 쉬는 워크스페이스는 목록에서 접혀 있어 고른 줄이 보이지 않는다.
    put(head, HERE, name !== "" && name === viewed ? "" : null);
    show(web, head, known.length > 0 ? known : looseStatuses(looseNames(head)));
  }
}

/** 프로젝트가 아닌 묶음에 든 줄의 이름 */
function looseNames(head: TreeElement): string[] {
  let group = head.parentElement;
  while (group?.parentElement && group.parentElement.querySelectorAll(`[${TREE_ITEM}]`).length === 1) group = group.parentElement;
  if (!group || group.querySelectorAll(`[${TREE_ITEM}]`).length !== 1) return [];
  return Array.from(group.querySelectorAll("*"))
    .filter((node) => node.children.length === 0)
    .map((node) => node.textContent?.trim() ?? "")
    .filter(Boolean);
}

export function clearStates(root: { querySelectorAll(selector: string): ArrayLike<{ remove(): void; removeAttribute(name: string): void }> }): void {
  for (const badge of Array.from(root.querySelectorAll(`[${STATE}]`))) badge.remove();
  for (const head of Array.from(root.querySelectorAll(`[${HERE}]`))) head.removeAttribute(HERE);
}

export function stateCss(at: (...selectors: string[]) => string): string[] {
  const badge = `[${STATE}]`;
  const mask = (share: number) => `-webkit-mask: ${ring(share, SIZE)}; mask: ${ring(share, SIZE)};`;
  const dot = (kind: string, color: string) => `${at(`${badge}[${DOT}="${kind}"]::after`)} { background: var(--colors-status-dot-${color}); }`;
  return [
    `${at(badge)} { display: block !important; position: absolute !important; left: 50%; top: 50%; width: ${SIZE}px; height: ${SIZE}px; margin: ${-SIZE / 2}px 0 0 ${-SIZE / 2}px; pointer-events: none; visibility: visible; }`,
    // 오른쪽에 띄운 목록에는 줄마다 상태가 있다.
    `${at(`[${TREE_OPEN}] ${badge}`)} { display: none !important; }`,
    `${at(`${badge}[${RING}]::before`)} { content: ""; position: absolute; inset: 0; background: var(--colors-accent); }`,
    `${at(`${badge}[${RING}="running"]::before`)} { ${mask(0.3)} }`,
    `${at(`${badge}[${RING}="waiting"]::before`)} { ${mask(0.12)} }`,
    `@media (prefers-reduced-motion: no-preference) {
      ${at(`${badge}[${RING}]::before`)} { animation: material-you-turn 2400ms steps(48) infinite; }
      ${at(`${badge}[${RING}="waiting"]::before`)} { animation-duration: 4800ms; } }`,
    `${at(`${badge}[${DOT}]::after`)} { content: ""; position: absolute; top: 2px; right: 2px; width: ${DOT_SIZE}px; height: ${DOT_SIZE}px; border-radius: 50%; box-shadow: 0 0 0 2px var(--colors-surface-sidebar); }`,
    dot("ask", "warning"),
    dot("failed", "danger"),
    dot("new", "success"),
  ];
}
