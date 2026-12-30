import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import type { Colors, Look, preferences } from "../shared/contracts";
import { readImage, sourceFromImage, type Image } from "./image";
import { colorsFromSource, isDark, rolesFromSource, sourceFromHex } from "./palette";
import { parseThemeFile, type ThemeFile } from "./theme-file";

export type Preferences = z.infer<(typeof preferences)["schema"]>;

const DEFAULT_OPACITY = 85;

export interface Built {
  look: Look;
  image: Image | null;
}

/** 지켜볼 파일은 읽기 전에 `onFile`로 알린다. 읽기에 실패해도 다시 생기는지 지켜봐야 한다. */
export async function buildLook(
  prefs: Preferences,
  libraryFile: (id: string) => string,
  onFile: (file: string) => void,
): Promise<Built> {
  let target = prefs.path.trim();
  if (prefs.source === "windows") target = windowsWallpaper();
  else if (prefs.source === "library") target = libraryFile(prefs.libraryId);
  if (!target) throw new Error("설정에서 파일 경로를 정해 주세요");
  if (!path.isAbsolute(target)) throw new Error("파일 경로는 절대 경로여야 합니다");
  onFile(target);

  let theme: ThemeFile | null = null;
  let imagePath: string | null = target;
  if (prefs.source === "file") {
    theme = parseThemeFile(await readFile(target, "utf8"), target);
    imagePath = theme.image;
    if (imagePath) onFile(imagePath);
  }

  const image = imagePath ? await readImage(imagePath) : null;
  const seed = theme?.source ?? (image ? undefined : theme?.accent);
  let source: number;
  if (seed) source = sourceFromHex(seed);
  else if (image) source = sourceFromImage(image);
  else throw new Error("색을 뽑을 이미지나 원본 색이 없습니다");

  const light = colorsFromSource(source, false);
  const dark = colorsFromSource(source, true);
  if (theme) {
    const themeIsDark = theme.bg ? isDark(theme.bg) : theme.mode === "dark";
    applyOverrides(themeIsDark ? dark : light, theme);
  }

  return {
    image,
    look: {
      mode: prefs.mode === "auto" ? (theme?.mode ?? "system") : prefs.mode,
      light,
      dark,
      roles: {
        light: rolesFromSource(source, false, light),
        dark: rolesFromSource(source, true, dark),
      },
      wallpaper: prefs.wallpaper && image ? image.id : null,
      libraryId: prefs.source === "library" ? prefs.libraryId : null,
      tiles: prefs.tiles,
      sidebar: prefs.sidebar,
      rail: prefs.rail,
      opacity: prefs.opacity ?? theme?.opacity ?? DEFAULT_OPACITY,
      dim: prefs.dim ?? theme?.dim ?? 0,
      blur: prefs.blur ?? theme?.blur ?? 0,
    },
  };
}

/** 테마 파일이 직접 적은 색은 계산값보다 앞선다. 적힌 밝기 쪽에만 얹는다. */
function applyOverrides(colors: Colors, theme: ThemeFile): void {
  if (theme.bg) colors.background = theme.bg;
  if (theme.panel) colors.raised = theme.panel;
  if (theme.fg) colors.foreground = theme.fg;
  if (theme.border) colors.border = theme.border;
  if (theme.accent) colors.accent = theme.accent;
}

function windowsWallpaper(): string {
  const appData = process.env.APPDATA;
  if (process.platform !== "win32" || !appData) {
    throw new Error("바탕화면 읽기는 Windows에서만 됩니다. 이미지 파일을 골라 주세요");
  }
  return path.join(appData, "Microsoft", "Windows", "Themes", "TranscodedWallpaper");
}
