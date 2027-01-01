// 진행 표시. Paseo는 도는 호와 가운데 점(에이전트가 답하는 중), 멈춘 점선 고리(백그라운드 작업만 남음)를 쓴다.
// 둘 다 Material 3의 원형 진행 표시로 바꾸고, 백그라운드는 호를 짧게 하고 천천히 돌려 구별한다.

const SIZE = 14;
/** 제공자 아이콘을 감쌀 때의 지름. 아이콘은 그 안에 들어가게 줄인다. */
const AROUND = 18;
const ICON_SCALE = 0.7;
const STROKE = 2;
/** 호와 고리 사이의 틈 */
const GAP = 2;
/** 호가 한 바퀴에서 차지하는 몫 */
const RUNNING = 0.35;
const WAITING = 0.2;
const TURN_MS = 2400;
/** 오래 떠 있는 표시라 매 프레임 그리지 않고 초당 20번만 움직인다. */
const STEPS = (TURN_MS / 1000) * 20;

const id = (name: string) => `[data-testid="${name}"]`;

/** 색 하나로 칠할 수 있도록, 옅은 고리까지 한 장의 마스크에 투명도로 담는다. */
export function ring(share: number, size: number): string {
  const radius = (size - STROKE) / 2;
  const length = 2 * Math.PI * radius;
  const arc = length * share;
  // 둥근 끝이 양쪽으로 굵기의 절반씩 더 나온다.
  const start = arc + STROKE + GAP;
  const track = length - arc - 2 * (STROKE + GAP);
  const circle = `cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="none" stroke="#000" stroke-width="${STROKE}" stroke-linecap="round"`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><circle ${circle} stroke-dasharray="${arc} ${length}"/><circle ${circle} stroke-opacity=".3" stroke-dasharray="${track} ${length}" stroke-dashoffset="${-start}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center / 100% 100% no-repeat`;
}

export function loaderCss(on: string): string {
  // `:has()`는 `marks.ts`가 드문 표시 속성으로 바꾼다. 그래야 고리 안에 있지 않은 요소에는 아래의 `>` 규칙을 대 보지 않는다.
  const ringOf = (name: string) => `${id(name)}:has(> div)`;
  const running = `${on} ${ringOf("status-ring")}`;
  const waiting = `${on} ${id("status-waiting-ring")}`;
  const mask = (share: number, size = SIZE) => `-webkit-mask: ${ring(share, size)}; mask: ${ring(share, size)};`;
  const face = "box-sizing: border-box; border: 0; border-radius: 0; background: var(--colors-accent);";
  /** 탭처럼 제공자 아이콘에 겹쳐 놓는 자리 */
  const labels = ['[aria-label="Agent running"]', '[aria-label="Agent waiting"]'];
  const badge = `:is(${labels.join(", ")})`;
  const spinner = `${running} > :nth-child(2)`;
  return [
    // 회전은 Paseo의 것을 그대로 쓴다. 고리(첫째)와 가운데 점(셋째)은 감춘다.
    `${running} > :not(:nth-child(2)) { visibility: hidden; }`,
    `${spinner}, ${spinner} > div { position: absolute; inset: 0; width: auto; height: auto; }`,
    `${spinner} > div { opacity: 1; ${face} ${mask(RUNNING)} }`,
    `${waiting} { position: relative; }`,
    `${on} ${ringOf("status-waiting-ring")} > * { visibility: hidden; }`,
    `${waiting}::after { content: ""; position: absolute; inset: 0; ${face} ${mask(WAITING)} }`,
    // 아이콘 귀퉁이에 얹으면 서로 가리므로, 고리로 아이콘을 감싼다.
    `${labels.map((label) => `${on} ${label}`).join(", ")} { inset: ${-(AROUND - SIZE) / 2}px; width: auto; height: auto; }`,
    `${on} ${badge} > [data-testid] { width: 100%; height: 100%; background: none; }`,
    `${on} ${badge} > ${ringOf("status-ring")} > :nth-child(2) > div { ${mask(RUNNING, AROUND)} }`,
    `${on} ${badge} > ${id("status-waiting-ring")}::after { ${mask(WAITING, AROUND)} }`,
    `${on} :has(> ${badge}) { margin-right: ${(AROUND - SIZE) / 2}px; }`,
    `${on} :has(> ${badge}) > :first-child { transform: scale(${ICON_SCALE}); }`,
    `@media (prefers-reduced-motion: no-preference) { ${waiting}::after { animation: material-you-turn ${TURN_MS}ms steps(${STEPS}) infinite; } }`,
    `@keyframes material-you-turn { to { transform: rotate(360deg); } }`,
  ].join("\n");
}
