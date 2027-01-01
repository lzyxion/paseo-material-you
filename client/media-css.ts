import type { Roles } from "../shared/contracts";
import { LEVEL2 } from "./material-css";

// 플러그인 소개의 사진 줄. 옆으로 넘겨지지만 스크롤바가 숨겨져 있어, 일반 마우스로는 잘린 사진을 볼 수 없다.
// 브라우저가 그려 주는 넘김 단추(`::scroll-button`)를 양 끝에 띄운다. Paseo의 화면에 요소를 끼우지 않아도 되고,
// 넘길 것이 없는 쪽의 단추는 브라우저가 꺼 준다.

const SIZE = 36;
const INSET = 8;
/** 더 있는 쪽의 사진이 옅어지는 폭 */
const FADE = 48;

const arrow = (path: string, color: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`,
  )}") center / 20px no-repeat`;

export function mediaCss(on: string, roles: Roles): string {
  const row = `${on} [data-testid^="plugin-page"] div:has(> div > button > div > img)`;
  const button = (side: string) => `${row}::scroll-button(${side})`;
  const face = (path: string) => `${arrow(path, roles.onSecondaryContainer)}, var(--md-secondary-container)`;
  return [
    // 넘칠 때만 움직임이 걸리므로, 사진이 적으면 옅어지는 곳도 없다.
    `@property --my-fade-left { syntax: "<length>"; inherits: false; initial-value: 0px; }`,
    `@property --my-fade-right { syntax: "<length>"; inherits: false; initial-value: 0px; }`,
    `@keyframes material-you-media { 0% { --my-fade-left: 0px; --my-fade-right: ${FADE}px; } 15%, 85% { --my-fade-left: ${FADE}px; --my-fade-right: ${FADE}px; } 100% { --my-fade-left: ${FADE}px; --my-fade-right: 0px; } }`,
    `${row} { anchor-name: --my-media; scroll-snap-type: x proximity;
      mask-image: linear-gradient(to right, transparent, #000 var(--my-fade-left), #000 calc(100% - var(--my-fade-right)), transparent);
      animation: material-you-media linear both; animation-timeline: scroll(self inline); }`,
    `${row} > div > button { scroll-snap-align: start; }`,
    `@media (prefers-reduced-motion: no-preference) { ${row} { scroll-behavior: smooth; } }`,
    `${button("*")} { position: absolute; position-anchor: --my-media; top: anchor(center); translate: 0 -50%; z-index: 1; box-sizing: border-box; width: ${SIZE}px; height: ${SIZE}px;
      padding: 0; border: 0; border-radius: 50%; box-shadow: ${LEVEL2}; cursor: pointer; -webkit-app-region: no-drag; transition: opacity 150ms; }`,
    `${button("left")} { content: "" / "Previous"; left: calc(anchor(left) + ${INSET}px); background: ${face("M15 18l-6-6 6-6")}; }`,
    `${button("right")} { content: "" / "Next"; right: calc(anchor(right) + ${INSET}px); background: ${face("M9 18l6-6-6-6")}; }`,
    `${button("*")}:hover { filter: brightness(1.15); }`,
    `${button("*")}:focus-visible { outline: 2px solid var(--colors-accent); outline-offset: 2px; }`,
    `${button("*")}:disabled { opacity: 0; pointer-events: none; }`,
  ].join("\n");
}
