const ORIGIN = "https://konachan.net";
/** 전체 이용가(safe)로 분류된, 화면을 채울 만한 크기의 그림만 찾는다. */
const TAGS = "order:random rating:safe width:1920.. height:1080..";
const CANDIDATES = 20;
const MAX_LIST_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const LIST_TIMEOUT_MS = 15_000;
const IMAGE_TIMEOUT_MS = 60_000;

/** 무작위 그림 한 장의 바이트를 돌려준다. */
export async function fetchRandomImage(): Promise<Uint8Array> {
  const list = new URL("/post.json", ORIGIN);
  list.searchParams.set("limit", String(CANDIDATES));
  list.searchParams.set("tags", TAGS);
  const body = await download(list, MAX_LIST_BYTES, LIST_TIMEOUT_MS);
  const url = pickImage(parseList(body));
  if (!url) throw new Error("조건에 맞는 이미지가 없습니다. 다시 시도해 주세요");
  return download(url, MAX_IMAGE_BYTES, IMAGE_TIMEOUT_MS);
}

function parseList(body: Uint8Array): unknown {
  try {
    return JSON.parse(Buffer.from(body).toString("utf8"));
  } catch {
    throw new Error("이미지 목록을 읽지 못했습니다");
  }
}

/** 서버가 조건을 무시해도 걸러지도록 등급과 크기를 다시 확인한다. */
export function pickImage(posts: unknown): URL | null {
  if (!Array.isArray(posts)) return null;
  for (const post of posts as Record<string, unknown>[]) {
    if (typeof post !== "object" || post === null || post.rating !== "s") continue;
    const { width, height } = post;
    if (typeof width !== "number" || typeof height !== "number") continue;
    const ratio = width / height;
    if (width < 1920 || height < 1080 || ratio < 1.3 || ratio > 2.5) continue;
    // PNG 원본은 클 수 있어 서비스가 만들어 둔 JPEG을 먼저 쓴다.
    const url = allowed(post.jpeg_url) ?? allowed(post.file_url);
    if (url) return url;
  }
  return null;
}

function allowed(value: unknown): URL | null {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.origin === ORIGIN && !url.username && !url.password ? url : null;
}

async function download(url: URL, max: number, timeout: number): Promise<Uint8Array> {
  try {
    // React Native의 전역 타입이 Node의 AbortSignal과 어긋나 타입만 맞춘다.
    const signal = AbortSignal.timeout(timeout) as unknown as RequestInit["signal"];
    const response = await fetch(url.href, { redirect: "error", signal });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > max) throw new Error("파일이 너무 큽니다");
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`이미지를 받지 못했습니다 (${reason})`);
  }
}
