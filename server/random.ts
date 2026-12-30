import { formatOf } from "./image";
import { findImages, parseSource } from "./random-url";

const ORIGIN = "https://konachan.net";
/** 전체 이용가(safe)로 분류된, 화면을 채울 만한 크기의 그림만 찾는다. */
const TAGS = "order:random rating:safe width:1920.. height:1080..";
const CANDIDATES = 20;
const MAX_LIST_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const LIST_TIMEOUT_MS = 15_000;
const IMAGE_TIMEOUT_MS = 60_000;
/** 고른 주소가 이미지가 아니면 목록에서 다시 골라 보는 횟수 */
const TRIES = 3;

/** 무작위 그림 한 장의 바이트를 돌려준다. `source`는 사용자가 적은 주소이고, 비어 있으면 기본 서비스를 쓴다. */
export async function fetchRandomImage(source = ""): Promise<Uint8Array> {
  if (source) return fetchFrom(source);
  const list = new URL("/post.json", ORIGIN);
  list.searchParams.set("limit", String(CANDIDATES));
  list.searchParams.set("tags", TAGS);
  const body = await download(list, MAX_LIST_BYTES, LIST_TIMEOUT_MS);
  const url = pickImage(parseList(body));
  if (!url) throw new Error("조건에 맞는 이미지가 없습니다. 다시 시도해 주세요");
  return download(url, MAX_IMAGE_BYTES, IMAGE_TIMEOUT_MS);
}

/** 주소가 이미지를 바로 주면 그대로 쓰고, JSON을 주면 그 안의 이미지 주소 중 하나를 받는다. */
async function fetchFrom(source: string): Promise<Uint8Array> {
  const url = parseSource(source);
  if (!url) throw new Error("랜덤 이미지 주소가 올바르지 않습니다");
  const body = await download(url, MAX_IMAGE_BYTES, IMAGE_TIMEOUT_MS, "follow");
  if (usable(body)) return body;
  const images = findImages(parseList(body), url);
  if (images.length === 0) throw new Error("응답에서 이미지 주소를 찾지 못했습니다");
  for (let i = 0; i < TRIES && images.length > 0; i++) {
    const [image] = images.splice(Math.floor(Math.random() * images.length), 1);
    if (!image) break;
    const bytes = await download(image, MAX_IMAGE_BYTES, IMAGE_TIMEOUT_MS, "follow").catch(() => null);
    if (bytes && isUsable(bytes)) return bytes;
  }
  throw new Error("응답에 적힌 주소에서 JPEG나 PNG를 받지 못했습니다");
}

function isUsable(bytes: Uint8Array): boolean {
  const format = formatOf(bytes);
  return format === "jpeg" || format === "png";
}

/** 등록할 수 있는 이미지인지. 이미지이긴 한데 쓸 수 없는 형식이면 까닭을 알린다. */
function usable(bytes: Uint8Array): boolean {
  if (formatOf(bytes) && !isUsable(bytes)) throw new Error("JPEG와 PNG만 받을 수 있습니다");
  return isUsable(bytes);
}

function parseList(body: Uint8Array): unknown {
  try {
    return JSON.parse(Buffer.from(body).toString("utf8"));
  } catch {
    throw new Error("이미지도 JSON도 아닌 응답입니다");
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

async function download(
  url: URL,
  max: number,
  timeout: number,
  redirect: "error" | "follow" = "error",
): Promise<Uint8Array> {
  try {
    // React Native의 전역 타입이 Node의 AbortSignal과 어긋나 타입만 맞춘다.
    const signal = AbortSignal.timeout(timeout) as unknown as RequestInit["signal"];
    const response = await fetch(url.href, {
      redirect,
      signal,
      headers: { accept: "image/jpeg, image/png, application/json;q=0.9, */*;q=0.1" },
    });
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
