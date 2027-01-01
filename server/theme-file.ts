import path from "node:path";
import { failure } from "../shared/errors";
import { parse, TomlError } from "smol-toml";

export interface ThemeFile {
  mode: "light" | "dark" | "system";
  accent?: string;
  bg?: string;
  panel?: string;
  fg?: string;
  border?: string;
  source?: string;
  opacity?: number;
  dim: number;
  blur: number;
  image: string | null;
}

type Table = Record<string, unknown>;

const table = (value: unknown): Table =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Table) : {};
const hex = (value: unknown) =>
  typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
const number = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : undefined;

/** 해석기의 오류에는 파일의 내용이 섞여 있다. 그림 파일을 적으면 깨진 글자가 나오므로 줄 번호만 알린다. */
function read(text: string) {
  try {
    return parse(text);
  } catch (error) {
    throw failure("notToml", error instanceof TomlError ? `${error.line}:${error.column}` : "");
  }
}

/** 형식은 README의 "테마 파일" 절을 따른다. 모르는 값은 버린다. */
export function parseThemeFile(text: string, file: string): ThemeFile {
  const root = table(read(text));
  const app = table(root.app);
  const wallpaper = table(root.wallpaper);
  const dynamic = table(table(root.terminal).dynamic);
  const name = typeof wallpaper.file === "string" ? wallpaper.file.trim() : "";
  return {
    mode: app.mode === "light" || app.mode === "dark" ? app.mode : "system",
    accent: hex(app.accent),
    bg: hex(app.bg),
    panel: hex(app.bg_panel),
    fg: hex(app.fg),
    border: hex(app.border),
    source: hex(dynamic["source-color"]),
    opacity: number(app.opacity, 30, 100),
    dim: number(wallpaper.dim, 0, 90) ?? 0,
    blur: number(wallpaper.blur, 0, 60) ?? 0,
    image: name ? path.resolve(path.dirname(file), name) : null,
  };
}
