// 칸의 폭이 바뀌면 대화의 줄이 한꺼번에 다시 나뉜다. 바뀌기 전의 모습을 사본으로 겹쳐 두고 흐리면,
// 글이 튀지 않고 새 줄로 서서히 넘어간다. 대화는 길 수 있으므로 화면에 보이는 부분만 복제한다.

export interface ChatNode {
  readonly nodeType: number;
  readonly textContent: string | null;
  readonly childNodes: ArrayLike<ChatNode>;
}
export interface ChatEl<E> extends ChatNode {
  readonly children: ArrayLike<E>;
  readonly offsetHeight: number;
  readonly offsetWidth: number;
  readonly style: { cssText: string };
  getBoundingClientRect(): { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
  querySelectorAll(selector: string): ArrayLike<E>;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  cloneNode(deep: boolean): E;
  append(child: E): void;
  remove(): void;
}

/** 대화의 사본. 안쪽 이름은 테마의 규칙이 걸리게 그대로 두므로, 대화를 찾을 때는 이것을 빼야 한다. */
export const CHAT_GHOST = "data-my-chat-ghost";
/** 사본을 띄우거나 입력창을 늘이는 동안 가로로 넘쳐도 자르지 않을 상자 */
export const CHAT_OPEN = "data-my-chat-open";
/** 폭을 이어 가는 동안의 입력창. 안내 글이 밖으로 넘치지 않게 한다. */
export const CHAT_CARD = "data-my-chat-card";
export const chatGhostCss = [
  `[${CHAT_OPEN}] { overflow-x: visible !important; overflow-y: clip !important; }`,
  `[${CHAT_CARD}] { overflow: clip !important; }`,
  `[${CHAT_GHOST}] { position: absolute; z-index: 1; left: 0; top: 0; overflow: hidden; pointer-events: none; }`,
].join("\n");

const HEAVY = "iframe, webview, video, audio, object, embed, canvas";
/** 이보다 작은 것은 통째로 복제한다(보이는 높이의 배수). */
const WHOLE = 1.2;

const hasText = (node: ChatNode) => Array.from(node.childNodes).some(({ nodeType, textContent }) => nodeType === 3 && textContent?.trim());

/**
 * 지금 배치된 모습대로 `scroll`의 사본을 만들어 `parent`에 세운다. `shift`는 적어 둔 스크롤 자리와 지금의 차이다.
 * 크기를 잰 뒤에 배치가 바뀌어도 되도록 폭과 자리를 모두 값으로 적는다.
 */
export function copyChat<E extends ChatEl<E>>(make: () => E, scroll: E, parent: E, outline: E | null, shift: number): E {
  const view = scroll.getBoundingClientRect();
  const top = view.y + shift;
  const bottom = top + view.height;
  /** 보이는 첫 조각. 앞부분을 뺀 만큼 사본이 위로 올라가므로, 이것으로 자리를 맞춘다. */
  let first: { copy: E; y: number } | null = null;
  const visit = (node: E): E | null => {
    const rect = node.getBoundingClientRect();
    if (rect.height > 0 && (rect.y + rect.height <= top || rect.y >= bottom)) return null;
    if (rect.height <= view.height * WHOLE || node.children.length === 0 || hasText(node)) {
      const copy = node.cloneNode(true);
      if (rect.height > 0) first ??= { copy, y: rect.y - top };
      return copy;
    }
    const copy = node.cloneNode(false);
    for (const child of Array.from(node.children)) {
      const part = visit(child);
      if (part) copy.append(part);
    }
    return copy;
  };

  const ghost = make();
  ghost.setAttribute(CHAT_GHOST, "");
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("inert", "");
  ghost.style.cssText = `width: ${view.width}px; height: ${view.height}px;`;
  const inner = make();
  inner.style.cssText = `width: ${view.width}px;`;
  for (const child of Array.from(scroll.children)) {
    const copy = visit(child);
    if (copy) inner.append(copy);
  }
  ghost.append(inner);
  if (outline) {
    const at = outline.getBoundingClientRect();
    const copy = outline.cloneNode(true);
    copy.style.cssText = `position: absolute; inset: auto; left: ${at.x - view.x}px; top: ${at.y - view.y}px; width: ${at.width}px; height: ${at.height}px;`;
    ghost.append(copy);
  }
  for (const heavy of Array.from(ghost.querySelectorAll(HEAVY))) heavy.remove();
  for (const node of Array.from(ghost.querySelectorAll("[id]"))) node.removeAttribute("id");
  parent.append(ghost);
  const start = first as { copy: E; y: number } | null;
  if (start) {
    const off = start.y - (start.copy.getBoundingClientRect().y - ghost.getBoundingClientRect().y);
    if (Math.abs(off) >= 0.5) inner.style.cssText = `width: ${view.width}px; position: relative; top: ${off}px;`;
  }
  return ghost;
}
