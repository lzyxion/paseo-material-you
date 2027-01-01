import { failure } from "../shared/errors";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import type { Colors, Look, preferences } from "../shared/contracts";
import { readImage, sourceFromImage, type Image } from "./image";
import { colorsFromSource, isDark, rolesFromSource, sourceFromHex } from "./palette";
import { parseThemeFile, type ThemeFile } from "./theme-file";

export type Preferences = z.infer<(typeof preferences)["schema"]>;

const DEFAULT_OPACITY = 85;
/** 월페이퍼를 아직 고르지 않았을 때 쓰는 Material의 기본 색 */
const DEFAULT_SEED = "#6750A4";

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
  const unset = prefs.source === "library" && !prefs.libraryId;
  let target: string | null = null;
  if (!unset) {
    target = prefs.source === "library" ? libraryFile(prefs.libraryId) : prefs.path.trim();
    if (!target) throw failure("pathMissing");
    if (!path.isAbsolute(target)) throw failure("pathRelative");
    onFile(target);
  }

  let theme: ThemeFile | null = null;
  let imagePath = target;
  if (prefs.source === "file" && target) {
    theme = parseThemeFile(await readFile(target, "utf8"), target);
    imagePath = theme.image;
    if (imagePath) onFile(imagePath);
  }

  const image = imagePath ? await readImage(imagePath) : null;
  const picked = prefs.source === "library" && prefs.pickColor ? prefs.color : null;
  const seed = picked ?? (unset ? DEFAULT_SEED : (theme?.source ?? (image ? undefined : theme?.accent)));
  let source: number;
  if (seed) source = sourceFromHex(seed);
  else if (image) source = sourceFromImage(image);
  else throw failure("noColorSource");

  const light = colorsFromSource(source, false, picked !== null);
  const dark = colorsFromSource(source, true, picked !== null);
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
        light: rolesFromSource(source, false, light, picked !== null),
        dark: rolesFromSource(source, true, dark, picked !== null),
      },
      wallpaper: image ? image.id : null,
      libraryId: prefs.source === "library" && !unset ? prefs.libraryId : null,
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
