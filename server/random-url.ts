// 사용자가 적은 주소의 응답에서 이미지를 찾는다. 서비스마다 모양이 달라 이름으로 원본에 가까운 것을 고른다.

/** 앞에 있을수록 원본일 가능성이 높다. */
const KEYS = [
  "jpeg_url",
  "file_url",
  "original",
  "full",
  "download_url",
  "path",
  "image_url",
  "imageurl",
  "image",
  "img",
  "large_file_url",
  "large",
  "raw",
  "regular",
  "src",
  "url",
];
/** 작은 미리보기나 그림이 아닌 것 */
const SKIP = /thumb|preview|sample|small|tiny|avatar|icon|profile|source|page|html|author|user|artist/i;
const PICTURE = /\.(jpe?g|png)$/i;
const OTHER_FILE = /\.(webp|gif|avif|svg|mp4|webm|zip|html?|json)$/i;
const MAX_DEPTH = 8;

interface Found {
  url: URL;
  score: number;
}

/** 주소로 쓸 수 있으면 URL을, 아니면 null을 돌려준다. */
export function parseSource(text: string): URL | null {
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url : null;
}

/** 응답이 이 컴퓨터나 내부망을 가리키면 따라가지 않는다. 사용자가 적은 곳과 같은 호스트는 괜찮다. */
function reachable(url: URL, base: URL): boolean {
  if (url.hostname === base.hostname) return true;
  const host = url.hostname.toLowerCase();
  return !(
    host === "localhost" ||
    host.startsWith("[") ||
    /\.(local|localhost|internal|lan)$/.test(host) ||
    /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)
  );
}

function read(value: string, key: string, base: URL): Found | null {
  const text = value.trim();
  if (!/^(https?:\/\/|\/)/i.test(text) || !URL.canParse(text, base.href)) return null;
  const url = parseSource(new URL(text, base.href).href);
  if (!url || OTHER_FILE.test(url.pathname) || !reachable(url, base)) return null;
  const rank = KEYS.indexOf(key.toLowerCase());
  const picture = PICTURE.test(url.pathname);
  if (rank < 0 && !picture) return null;
  // 확장자가 이미지면 이름보다 믿을 만하다. `url`은 게시물의 주소일 때도 있다.
  return { url, score: (picture ? 100 : 0) + (rank < 0 ? 0 : KEYS.length - rank) };
}

/** 항목마다 이미지 주소를 하나씩 고른다. 목록이면 항목이 여럿이고, 하나짜리 응답이면 하나다. */
export function findImages(body: unknown, base: URL): URL[] {
  const items: URL[] = [];
  const visit = (value: unknown, key: string, depth: number): Found | null => {
    if (typeof value === "string") return read(value, key, base);
    if (typeof value !== "object" || value === null || depth > MAX_DEPTH) return null;
    if (Array.isArray(value)) {
      for (const item of value) {
        const best = visit(item, key || "url", depth + 1);
        if (best) items.push(best.url);
      }
      return null;
    }
    let best: Found | null = null;
    for (const [name, child] of Object.entries(value)) {
      if (SKIP.test(name)) continue;
      const found = visit(child, name, depth + 1);
      if (found && (!best || found.score > best.score)) best = found;
    }
    return best;
  };
  const single = visit(body, "url", 0);
  return items.length > 0 ? items : single ? [single.url] : [];
}
