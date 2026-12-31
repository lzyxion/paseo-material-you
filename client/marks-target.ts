// `:has()`가 붙은 요소를 선택자에서 읽어 낸다. 표시를 그 요소에만 달기 위해 쓴다.
// 조건을 만족하는 조상마다 표시를 달면, 하나가 바뀔 때 브라우저가 화면 전체를 다시 계산한다.

/** 규칙이 겨누는 요소 */
export interface Target {
  /** 맨 바깥 요소를 겨눈다. */
  readonly root: boolean;
  /** 그 요소의 이름표 조건 */
  readonly own: string;
  /** 그 요소를 감싼, 이름표가 있는 가장 가까운 요소 */
  readonly within: string;
}

const TESTID = /\[data-testid[^\]]*\]/g;
const JOINT = /[\s>+~]/;

/** 닫는 괄호의 자리에서 짝이 맞는 여는 괄호의 자리로 간다. 규칙의 처음까지 없으면 -1 */
function opening(css: string, at: number): number {
  let depth = 1;
  for (let i = at - 1; i >= 0; i--) {
    const char = css.charAt(i);
    if (char === ")") depth++;
    else if (char === "(") {
      if (--depth === 0) return i;
    } else if (/[{};]/.test(char)) return -1;
  }
  return -1;
}

/** `at`부터 이 괄호가 닫히는 자리까지 읽는다. `joined`는 그 전에 다른 요소가 이어지는지다. */
function closing(css: string, at: number): { end: number; joined: boolean } {
  let joined = false;
  let done = false;
  let depth = 0;
  for (let i = at; i < css.length; i++) {
    const char = css.charAt(i);
    if (char === "(" || char === "[") depth++;
    else if (char === "]") depth--;
    else if (char === ")") {
      if (depth === 0) return { end: i + 1, joined };
      depth--;
    } else if (depth === 0 && char === ",") done = true;
    else if (depth === 0 && !done && JOINT.test(char)) joined = true;
  }
  return { end: css.length, joined };
}

/** `start`에서 `end`까지가 `:has(…)`일 때 그것이 붙은 요소. 확실하지 않은 조건은 뺀다. */
export function targetOf(css: string, start: number, end: number): Target {
  let root = false;
  let own = "";
  let within = "";
  /** 지금 읽는 묶음이 `:has()`가 붙은 요소 자신인지, 아니면 그것을 감싼 요소인지 */
  let self = true;
  let around = false;
  let text = "";
  let after = end;
  const close = () => {
    const ids = (text.match(TESTID) ?? []).join("");
    if (self) {
      own += ids;
      root ||= text.includes(":root");
    } else if (around) within ||= ids;
    text = "";
  };
  for (let i = start - 1; i >= 0; i--) {
    const char = css.charAt(i);
    if (char === "]") {
      const open = css.lastIndexOf("[", i);
      text = css.slice(open, i + 1) + text;
      i = open;
    } else if (char === ")") {
      i = opening(css, i);
    } else if (/[{};]/.test(char)) {
      break;
    } else if (char === "," || char === "(") {
      // 괄호 안의 앞선 후보는 건너뛰고 괄호 밖으로 나간다. 괄호 밖의 쉼표 앞은 다른 규칙이다.
      const open = char === "(" ? i : opening(css, i);
      const rest = closing(css, after);
      // 괄호 안에서 뒤에 다른 요소가 이어지면, 괄호가 붙은 요소는 이 요소가 아니다.
      if (open < 0 || rest.joined) break;
      close();
      after = rest.end;
      i = open;
      self = true;
    } else if (JOINT.test(char)) {
      close();
      let joint = char;
      while (i > 0 && JOINT.test(css.charAt(i - 1))) joint += css.charAt(--i);
      self = false;
      // `+`와 `~`의 앞은 감싼 요소가 아니라 형제다.
      around = !/[+~]/.test(joint);
    } else text = char + text;
  }
  close();
  return { root, own, within };
}
