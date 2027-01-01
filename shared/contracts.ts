import { defineRpc, defineSettings, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

/** 색 하나를 적는 형식 */
export const HEX = /^#[0-9A-F]{6}$/;

export const preferences = defineSettings({
  id: "appearance",
  scope: "host",
  version: 1,
  schema: z.object({
    /** library: 등록한 월페이퍼, file: TOML 테마 파일 */
    // 예전 버전이 저장한, 지금은 없는 값(windows, image)도 library로 읽는다.
    source: z.enum(["library", "file"]).catch("library"),
    path: z.string().default(""),
    /** source가 library일 때, 월페이퍼에서 뽑지 않고 `color`로 테마를 만든다. 배경 사진은 그대로다 */
    pickColor: z.boolean().default(false),
    color: z.string().regex(HEX).catch("#6750A4"),
    /** source가 library일 때 쓰는 월페이퍼의 식별자 */
    libraryId: z.string().default(""),
    /** 월페이퍼를 직접 고른 시각(ms). 같은 것을 다시 골라도 새 선택으로 알아본다 */
    pickedAt: z.number().default(0),
    /** 월페이퍼를 저절로 바꾸는 간격(분). null이면 바꾸지 않는다 */
    rotateMinutes: z.number().int().min(1).nullable().default(null),
    rotateFrom: z.enum(["library", "random"]).default("library"),
    /** 랜덤 이미지를 받을 주소. 비어 있으면 기본 서비스를 쓴다 */
    randomUrl: z.string().max(2000).default(""),
    mode: z.enum(["auto", "light", "dark"]).default("auto"),
    tiles: z.boolean().default(true),
    /** hug: 창 가장자리에 붙어 작업 영역을 곡선으로 감싼다, tile: 떠 있는 타일 */
    sidebar: z.enum(["hug", "tile"]).default("hug"),
    /** 사이드바를 접으면 숨기지 않고 아이콘 막대로 줄인다 */
    rail: z.boolean().default(true),
    /** null이면 테마 파일의 값, 그것도 없으면 85 */
    opacity: z.number().int().min(30).max(100).nullable().default(null),
    /** 사진을 어둡게 덮는 정도(%)와 흐림(px). null이면 테마 파일의 값, 그것도 없으면 0 */
    dim: z.number().int().min(0).max(90).nullable().default(null),
    blur: z.number().int().min(0).max(60).nullable().default(null),
  }),
});

export const colorsSchema = z.object({
  background: z.string(),
  foreground: z.string(),
  raised: z.string(),
  control: z.string(),
  border: z.string(),
  accent: z.string(),
  mutedForeground: z.string(),
  ring: z.string(),
  sidebar: z.string(),
  sidebarHover: z.string(),
  sidebarSelected: z.string(),
  surface3: z.string(),
  surface4: z.string(),
  foregroundExtraMuted: z.string(),
});
export type Colors = z.infer<typeof colorsSchema>;

/** Paseo 테마의 14칸에 들어가지 않는 Material 역할 색. 꾸밈 CSS가 쓴다. */
export const rolesSchema = z.object({
  onPrimary: z.string(),
  secondaryContainer: z.string(),
  onSecondaryContainer: z.string(),
  /** 설정 화면의 바탕과 카드. 카드가 늘 더 밝다 */
  settings: z.string(),
  settingsCard: z.string(),
  surfaceContainer: z.string(),
  surfaceContainerHigh: z.string(),
  surfaceContainerHighest: z.string(),
  outline: z.string(),
  inverseSurface: z.string(),
  inverseOnSurface: z.string(),
  error: z.string(),
  onError: z.string(),
  success: z.string(),
  warning: z.string(),
  merged: z.string(),
});
export type Roles = z.infer<typeof rolesSchema>;

export const lookSchema = z.object({
  mode: z.enum(["light", "dark", "system"]),
  light: colorsSchema,
  dark: colorsSchema,
  roles: z.object({ light: rolesSchema, dark: rolesSchema }),
  /** 배경 사진의 식별자. 사진이 없으면 null */
  wallpaper: z.string().nullable(),
  /** 지금 쓰는 등록한 월페이퍼. 자동으로 바뀌면 설정의 값과 다를 수 있다 */
  libraryId: z.string().nullable().default(null),
  tiles: z.boolean(),
  sidebar: z.enum(["hug", "tile"]),
  rail: z.boolean(),
  opacity: z.number(),
  dim: z.number(),
  blur: z.number(),
});
export type Look = z.infer<typeof lookSchema>;

export const lookStream = defineSubscription({
  name: "look.watch",
  input: z.object({}),
  event: z.object({ look: lookSchema.nullable(), error: z.string().nullable() }),
});

export const wallpaperRpc = defineRpc({
  name: "look.wallpaper",
  input: z.object({ id: z.string() }),
  output: z.instanceof(Uint8Array),
});

const wallpaperItemSchema = z.object({
  id: z.string(),
  /** 미리보기의 data URL */
  thumb: z.string().nullable(),
});
export type WallpaperItem = z.infer<typeof wallpaperItemSchema>;

export const listWallpapersRpc = defineRpc({
  name: "library.list",
  input: z.object({}),
  output: z.object({ items: z.array(wallpaperItemSchema) }),
});

export const addWallpaperRpc = defineRpc({
  name: "library.add",
  input: z.instanceof(Uint8Array),
  output: z.object({ id: z.string() }),
});

export const randomWallpaperRpc = defineRpc({
  name: "library.random",
  input: z.object({}),
  output: z.object({ id: z.string() }),
});

export const removeWallpaperRpc = defineRpc({
  name: "library.remove",
  input: z.object({ id: z.string() }),
  output: z.object({}),
});
