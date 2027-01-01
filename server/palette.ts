import { failure } from "../shared/errors";
import {
  Blend,
  DynamicScheme,
  Hct,
  QuantizerCelebi,
  SchemeTonalSpot,
  Score,
  TonalPalette,
  Variant,
  argbFromHex,
  argbFromRgb,
  hexFromArgb,
} from "@material/material-color-utilities";
import type { Colors, Roles } from "../shared/contracts";

const MAX_SAMPLE = 128;

export interface Pixels {
  width: number;
  height: number;
  data: Uint8Array;
}

/** 칸마다 평균을 내어 128px 이하로 줄인다. 투명한 픽셀은 색 분포를 흐리므로 뺀다. */
export function samplePixels({ width, height, data }: Pixels): number[] {
  const step = Math.max(1, Math.max(width, height) / MAX_SAMPLE);
  const out: number[] = [];
  for (let top = 0; top < height; top += step) {
    for (let left = 0; left < width; left += step) {
      const bottom = Math.min(height, Math.ceil(top + step));
      const right = Math.min(width, Math.ceil(left + step));
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let y = Math.floor(top); y < bottom; y++) {
        for (let x = Math.floor(left); x < right; x++) {
          const i = (y * width + x) * 4;
          if (data[i + 3] !== 255) continue;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          n++;
        }
      }
      if (n > 0) out.push(argbFromRgb(Math.round(r / n), Math.round(g / n), Math.round(b / n)));
    }
  }
  return out;
}

export function sourceFromPixels(pixels: Pixels): number {
  const samples = samplePixels(pixels);
  if (samples.length === 0) throw failure("transparentImage");
  return Score.score(QuantizerCelebi.quantize(samples, MAX_SAMPLE))[0];
}

export function sourceFromHex(hex: string): number {
  return argbFromHex(hex);
}

/** `SchemeTonalSpot`이 쓰는 강조색의 선명함 */
const SPOT_CHROMA = 36;

/**
 * `SchemeTonalSpot`은 색조만 따르고 선명함은 늘 같다. 사진에서 뽑은 색에는 그대로 쓰고,
 * 사용자가 직접 고른 색(`vivid`)에는 그 선명함만큼 모든 색을 짙거나 옅게 한다.
 */
function schemeOf(source: number, isDark: boolean, vivid: boolean): DynamicScheme {
  const color = Hct.fromInt(source);
  if (!vivid) return new SchemeTonalSpot(color, isDark, 0);
  const scale = color.chroma / SPOT_CHROMA;
  const palette = (chroma: number, most = Number.POSITIVE_INFINITY) =>
    TonalPalette.fromHueAndChroma(color.hue, chroma * Math.min(scale, most));
  return new DynamicScheme({
    sourceColorHct: color,
    variant: Variant.TONAL_SPOT,
    contrastLevel: 0,
    isDark,
    primaryPalette: palette(SPOT_CHROMA),
    secondaryPalette: palette(16, 2),
    // 바탕은 너무 물들면 글자를 오래 읽기 어렵다.
    neutralPalette: palette(6, 1.5),
    neutralVariantPalette: palette(8, 1.5),
  });
}

/** 원본 색 하나를 Material 3 역할 색으로 펼쳐 Paseo의 14칸에 맞춘다. */
export function colorsFromSource(source: number, dark: boolean, vivid = false): Colors {
  const s = schemeOf(source, dark, vivid);
  return {
    background: hexFromArgb(s.surface),
    foreground: hexFromArgb(s.onSurface),
    raised: hexFromArgb(s.surfaceContainer),
    control: hexFromArgb(s.surfaceContainerHigh),
    border: hexFromArgb(s.outlineVariant),
    accent: hexFromArgb(s.primary),
    mutedForeground: hexFromArgb(s.onSurfaceVariant),
    ring: hexFromArgb(s.outline),
    // 두 사이드바와 제목 줄은 테마색이 옅게 도는 거의 검정, 거의 흰색으로 작업 영역과 구분한다.
    sidebar: hexFromArgb(s.neutralVariantPalette.tone(dark ? 4 : 99)),
    sidebarHover: hexFromArgb(s.surfaceContainerHigh),
    sidebarSelected: hexFromArgb(s.secondaryContainer),
    surface3: hexFromArgb(s.surfaceContainerHighest),
    surface4: hexFromArgb(s.surfaceVariant),
    foregroundExtraMuted: hexFromArgb(s.outline),
  };
}

/** 상태를 뜻하는 고정된 색. 원본 색 쪽으로 색조를 조금 옮겨 화면과 어울리게 한다. */
const STATUS = { success: 0xff2e9e5b, warning: 0xffd98a1f, merged: 0xff8b5cf6 };

/** 테마 파일이 색을 직접 정했으면 `colors`가 계산값과 다르므로, 강조색 위의 글자색은 `colors`를 보고 고른다. */
export function rolesFromSource(source: number, dark: boolean, colors: Colors, vivid = false): Roles {
  const s = schemeOf(source, dark, vivid);
  const accent = Hct.fromInt(argbFromHex(colors.accent));
  const status = (color: number) => {
    const { hue, chroma } = Hct.fromInt(Blend.harmonize(color, source));
    return hexFromArgb(Hct.from(hue, Math.min(chroma, 48), dark ? 75 : 42).toInt());
  };
  return {
    onPrimary: hexFromArgb(Hct.from(accent.hue, accent.chroma, accent.tone < 60 ? 100 : 20).toInt()),
    secondaryContainer: colors.sidebarSelected,
    onSecondaryContainer: hexFromArgb(s.onSecondaryContainer),
    settings: hexFromArgb(dark ? s.surfaceContainerLow : s.surfaceContainer),
    settingsCard: hexFromArgb(dark ? s.surfaceContainerHigh : s.surfaceContainerLowest),
    surfaceContainer: colors.raised,
    surfaceContainerHigh: colors.control,
    surfaceContainerHighest: colors.surface3,
    outline: colors.ring,
    inverseSurface: hexFromArgb(s.inverseSurface),
    inverseOnSurface: hexFromArgb(s.inverseOnSurface),
    error: hexFromArgb(s.error),
    onError: hexFromArgb(s.onError),
    success: status(STATUS.success),
    warning: status(STATUS.warning),
    merged: status(STATUS.merged),
  };
}

export function isDark(hex: string): boolean {
  return Hct.fromInt(argbFromHex(hex)).tone < 50;
}

/** 긴 변이 `max`px 이하가 되게 줄인다. 투명한 곳은 검은 바탕 위에 놓인다. */
export function shrink({ width, height, data }: Pixels, max: number): Pixels {
  const scale = Math.max(1, Math.max(width, height) / max);
  const w = Math.max(1, Math.round(width / scale));
  const h = Math.max(1, Math.round(height / scale));
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const top = Math.floor((y * height) / h);
    const bottom = Math.max(top + 1, Math.floor(((y + 1) * height) / h));
    for (let x = 0; x < w; x++) {
      const left = Math.floor((x * width) / w);
      const right = Math.max(left + 1, Math.floor(((x + 1) * width) / w));
      const sum = [0, 0, 0];
      for (let sy = top; sy < bottom; sy++) {
        for (let sx = left; sx < right; sx++) {
          const i = (sy * width + sx) * 4;
          for (let c = 0; c < 3; c++) sum[c] += (data[i + c] * data[i + 3]) / 255;
        }
      }
      const count = (bottom - top) * (right - left);
      out.set([...sum.map((value) => Math.round(value / count)), 255], (y * w + x) * 4);
    }
  }
  return { width: w, height: h, data: out };
}
