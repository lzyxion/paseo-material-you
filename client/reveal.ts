import { Platform } from "react-native";

// 누른 자리에서 원이 퍼지며 새 화면이 드러난다. 화면 전체를 찍어 바꾸므로 사진과 색이 함께 넘어간다.

interface Transition {
  ready: Promise<void>;
  finished: Promise<void>;
  updateCallbackDone: Promise<void>;
}
interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}
interface PickedElement {
  getBoundingClientRect(): Box;
}
interface PickTarget {
  closest?(selector: string): PickedElement | null;
}
interface RevealGlobals {
  innerWidth: number;
  innerHeight: number;
  document: {
    documentElement: {
      setAttribute(name: string, value: string): void;
      removeAttribute(name: string): void;
      animate(
        frames: Record<string, string[]>,
        options: { duration: number; easing: string; fill?: "forwards"; pseudoElement: string },
      ): void;
    };
    startViewTransition?(update: () => Promise<void>): Transition;
  };
  matchMedia(query: string): { matches: boolean };
  addEventListener(type: PickEventType, listener: (event: PickEvent) => void, capture: true): void;
  removeEventListener(type: PickEventType, listener: (event: PickEvent) => void, capture: true): void;
}
type PickEventType = "pointerdown" | "click" | "keydown";
interface PickEvent {
  target: PickTarget | null;
  clientX: number;
  clientY: number;
}

const web = Platform.OS === "web" ? (globalThis as unknown as RevealGlobals) : null;
const ATTRIBUTE = "data-material-you-reveal";
const DURATION_MS = 850;
/** 덮는 넓이는 반지름의 제곱이라 천천히 출발해야 고르게 퍼져 보인다. */
const EASING = "cubic-bezier(0.45, 0, 0.25, 1)";
/** 이보다 오래전에 누른 것은 이번 변화와 관계없다고 본다. 랜덤 이미지를 받는 시간을 넉넉히 잡았다. */
const CLICK_MS = 15_000;
const PICKED = "button, a, [role='button'], [role='option'], [role='menuitem'], [role='switch']";
/** 넓어서 가운데가 아니라 손을 뗀 자리에서 시작할 곳 */
const WIDE = "input, [role='slider']";

const on = (part: string) => `:root[${ATTRIBUTE}]::view-transition${part}`;
export const revealCss = `
  ${on("")} { pointer-events: none; }
  ${on("-group(root)")}, ${on("-old(root)")}, ${on("-new(root)")} { animation: none; mix-blend-mode: normal; }
  /* 옛 화면은 원 안에서 걷어, 새 화면의 투명한 곳으로 비치지 않게 한다. */
  ${on("-old(root)")} {
    mask-image: radial-gradient(circle closest-side, #000 calc(100% - 1px), transparent 100%), linear-gradient(#000, #000);
    mask-repeat: no-repeat; mask-composite: exclude; mask-size: 0 0, 100% 100%; mask-position: 0 0, 0 0;
  }
  ${on("-new(root)")} {
    mask: radial-gradient(circle closest-side, #000 calc(100% - 1px), transparent 100%) 0 0 / 0 0 no-repeat;
  }`;

export interface Revealer {
  /** `update`는 새 화면이 다 칠해진 뒤에 끝나야 한다. */
  run(update: () => Promise<void>): Promise<void>;
  /** 진행 중인 효과가 끝나기를 기다린다. */
  idle(): Promise<void>;
  dispose(): void;
}

export function createRevealer(): Revealer {
  if (!web) return { run: (update) => update(), idle: async () => {}, dispose() {} };
  const { document } = web;
  const root = document.documentElement;
  let clicked: { x: number; y: number; at: number } | null = null;
  let running: Promise<void> | null = null;
  let wide: PickedElement | null = null;

  const center = (node: PickedElement) => {
    const box = node.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, at: Date.now() };
  };
  // 끌다가 밖에서 손을 떼면 click이 다른 요소로 가므로 누른 곳을 기억한다.
  const onDown = (event: PickEvent) => {
    wide = event.target?.closest?.(WIDE) ?? null;
  };
  const onClick = (event: PickEvent) => {
    // 고른 뒤에는 메뉴가 닫혀 자리가 사라지므로 누를 때 적어 둔다.
    const picked = event.target?.closest?.(PICKED);
    if (picked) clicked = center(picked);
    else if (wide) {
      const { left, top, width, height } = wide.getBoundingClientRect();
      const within = (value: number, from: number, size: number) => Math.min(from + size, Math.max(from, value));
      clicked = { x: within(event.clientX, left, width), y: within(event.clientY, top, height), at: Date.now() };
    }
    wide = null;
  };
  const onKey = (event: PickEvent) => {
    const typed = event.target?.closest?.(WIDE);
    if (typed) clicked = center(typed);
  };
  web.addEventListener("pointerdown", onDown, true);
  web.addEventListener("click", onClick, true);
  web.addEventListener("keydown", onKey, true);

  /** 저절로 바뀔 때는 누른 자리가 없으니 아무 데서나 시작한다. */
  function origin(): { x: number; y: number } {
    const recent = clicked && Date.now() - clicked.at < CLICK_MS ? clicked : null;
    clicked = null;
    const anywhere = (size: number) => size * (0.1 + 0.8 * Math.random());
    return recent ?? { x: anywhere(web!.innerWidth), y: anywhere(web!.innerHeight) };
  }

  function spread({ x, y }: { x: number; y: number }) {
    const { innerWidth: width, innerHeight: height } = web!;
    // 흐린 가장자리 1px이 화면 구석에 걸리지 않게 조금 넘긴다.
    const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 2;
    const sizeOf = (r: number) => `${2 * r}px ${2 * r}px`;
    const cornerOf = (r: number) => `${x - r}px ${y - r}px`;
    // 끝 값을 붙들지 않으면 전환이 걷히기 직전에 옛 화면이 한 번 비친다.
    const timing = { duration: DURATION_MS, easing: EASING, fill: "forwards" as const };
    // clip-path로 자르면 Chromium 152가 화면 배율을 빠뜨려, 배율이 2배인 화면에서 원이 절반 크기로 따로 퍼진다.
    root.animate(
      { maskSize: ["0px 0px", sizeOf(radius)], maskPosition: [`${x}px ${y}px`, cornerOf(radius)] },
      { ...timing, pseudoElement: "::view-transition-new(root)" },
    );
    // 두 원의 가장자리가 맞닿으면 그 줄이 비쳐 보여, 옛 화면을 걷는 원을 조금 작게 한다.
    const inner = Math.max(0, radius - 2);
    root.animate(
      {
        maskSize: ["0px 0px, 100% 100%", `${sizeOf(inner)}, 100% 100%`],
        maskPosition: [`${x}px ${y}px, 0px 0px`, `${cornerOf(inner)}, 0px 0px`],
      },
      { ...timing, pseudoElement: "::view-transition-old(root)" },
    );
  }

  return {
    async run(update) {
      const still = web.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!document.startViewTransition || still || running) return update();
      const from = origin();
      root.setAttribute(ATTRIBUTE, "");
      const transition = document.startViewTransition(update);
      const finish = () => {
        running = null;
        root.removeAttribute(ATTRIBUTE);
      };
      running = transition.finished.then(finish, finish);
      // 창이 가려져 있으면 효과만 건너뛰고 내용은 바뀐다.
      transition.ready.then(
        () => spread(from),
        () => {},
      );
      await transition.updateCallbackDone;
    },
    async idle() {
      await running;
    },
    dispose() {
      web.removeEventListener("pointerdown", onDown, true);
      web.removeEventListener("click", onClick, true);
      web.removeEventListener("keydown", onKey, true);
    },
  };
}
