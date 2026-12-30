import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import jpeg from "jpeg-js";
import { PNG } from "pngjs";
import { sourceFromPixels, type Pixels } from "./palette";

const MAX_BYTES = 50 * 1024 * 1024;

export interface Image {
  id: string;
  bytes: Buffer;
}

type Format = "jpeg" | "png" | "webp" | "gif" | "bmp";

/** 확장자는 믿지 않는다. Windows의 바탕화면 사본에는 확장자가 없다. */
export function formatOf(bytes: Uint8Array): Format | null {
  const head = Buffer.from(bytes.subarray(0, 12)).toString("latin1");
  if (head.startsWith("\xff\xd8\xff")) return "jpeg";
  if (head.startsWith("\x89PNG")) return "png";
  if (head.startsWith("RIFF") && head.endsWith("WEBP")) return "webp";
  if (head.startsWith("GIF8")) return "gif";
  if (head.startsWith("BM")) return "bmp";
  return null;
}

/** 이미지로 확인된 파일만 돌려준다. */
export async function readImage(file: string): Promise<Image> {
  const { size } = await stat(file);
  if (size > MAX_BYTES) throw new Error("이미지가 50MB보다 큽니다");
  const bytes = await readFile(file);
  if (!formatOf(bytes)) throw new Error("지원하는 이미지 파일이 아닙니다");
  return { id: imageId(bytes), bytes };
}

export function imageId(bytes: Uint8Array): string {
  return createHash("sha1").update(bytes).digest("hex").slice(0, 12);
}

export function decodeImage(bytes: Buffer): Pixels {
  const format = formatOf(bytes);
  if (format === "jpeg") {
    return jpeg.decode(bytes, { useTArray: true, maxMemoryUsageInMB: 1024, maxResolutionInMP: 120 });
  }
  if (format === "png") return PNG.sync.read(bytes);
  throw new Error("색 추출은 JPEG와 PNG만 지원합니다");
}

let cached: { id: string; source: number } | null = null;

export function sourceFromImage({ id, bytes }: Image): number {
  if (cached?.id === id) return cached.source;
  const source = sourceFromPixels(decodeImage(bytes));
  cached = { id, source };
  return source;
}
