import type { PluginClientContext } from "@getpaseo/plugin/client";
import { startWorkspaceStates } from "./workspace-states";
import { lookSchema, lookStream, wallpaperRpc, type Colors, type Look } from "../shared/contracts";
import {
  createBackdrop,
  onSystemModeChange,
  readCache,
  systemPrefersDark,
  writeCache,
} from "./web";

/** 첫 팔레트가 오기 전, 저장된 값도 없을 때 쓰는 Material 기본색. */
const FALLBACK: Colors = {
  background: "#111318",
  foreground: "#e2e2e9",
  raised: "#1e1f25",
  control: "#282a2f",
  border: "#44474f",
  accent: "#adc6ff",
  mutedForeground: "#c4c6d0",
  ring: "#8e9099",
  sidebar: "#0c0e13",
  sidebarHover: "#282a2f",
  sidebarSelected: "#3f4759",
  surface3: "#33353a",
  surface4: "#44474f",
  foregroundExtraMuted: "#8e9099",
};

/** 미리보기를 이보다 자주 그리지 않는다. */
const PREVIEW_MS = 50;
/** 저장 결과가 오지 않으면 미리보기를 거두는 시간 */
const PREVIEW_KEEP_MS = 10_000;
type Preview = Partial<Pick<Look, "opacity" | "dim" | "blur">>;
let preview: (patch: Preview) => void = () => {};

/** 저장하기 전에 화면에만 보인다. 저장한 모습이 오면 그것으로 바뀐다. */
export function previewLook(patch: Preview): void {
  preview(patch);
}

let shown: Look | null = null;
const watchers = new Set<() => void>();

/** 지금 화면에 칠해진 모습. 플러그인 화면도 이것을 써야 나머지 화면과 한 번에 바뀐다. */
export function shownLook(): Look | null {
  return shown;
}

export function onShownLook(listener: () => void): () => void {
  watchers.add(listener);
  return () => {
    watchers.delete(listener);
  };
}

export function startTheme(client: PluginClientContext): () => void {
  const backdrop = createBackdrop();
  const cached = lookSchema.safeParse(readCache());
  let look: Look | null = cached.success ? cached.data : null;
  let wallpaper: { id: string; url: string } | null = null;
  let latest: Look | null = null;
  /** 켜진 뒤 처음 모습을 갖췄는지. 그 전에는 효과 없이 바로 보여 준다 */
  let settled = false;
  let stopped = false;
  let removeTheme = () => {};
  let registered = "";

  function register(appearance: "light" | "dark", colors: Colors) {
    const key = JSON.stringify([appearance, colors]);
    if (key === registered) return;
    registered = key;
    removeTheme();
    removeTheme = client.addTheme({ id: "dynamic", name: "Material You", appearance, colors });
  }

  let trial: Preview | null = null;
  let drawing: ReturnType<typeof setTimeout> | undefined;
  let ending: ReturnType<typeof setTimeout> | undefined;
  const endPreview = () => {
    clearTimeout(drawing);
    clearTimeout(ending);
    drawing = undefined;
    trial = null;
  };
  preview = (patch) => {
    trial = { ...trial, ...patch };
    clearTimeout(ending);
    ending = setTimeout(() => {
      endPreview();
      apply();
    }, PREVIEW_KEEP_MS);
    drawing ??= setTimeout(() => {
      drawing = undefined;
      apply();
    }, PREVIEW_MS);
  };

  function apply() {
    if (!look) {
      register("dark", FALLBACK);
      return;
    }
    const dark = look.mode === "system" ? systemPrefersDark() : look.mode === "dark";
    const colors = dark ? look.dark : look.light;
    register(dark ? "dark" : "light", colors);
    if (wallpaper && wallpaper.id !== look.wallpaper) wallpaper = null;
    backdrop.update({ ...look, ...trial }, colors, dark ? look.roles.dark : look.roles.light, wallpaper?.url ?? null);
  }

  // 간격이나 불투명도 같은 조절에는 효과를 넣지 않는다.
  const face = (value: Look | null) =>
    value && JSON.stringify([value.wallpaper, value.mode, value.light, value.dark, value.roles]);
  const revealing = (next: Look) => settled && face(next) !== face(look);

  /** 새 사진이 준비된 뒤에 색과 함께 바꾼다. 그사이 더 새로운 모습이 오면 물러난다. */
  async function show(next: Look) {
    latest = next;
    // 앞의 효과가 끝나기 전에 바꾸면 퍼지던 원 안의 색이 갑자기 바뀐다.
    if (revealing(next)) await backdrop.idle();
    if (stopped || latest !== next) return;
    const id = next.wallpaper;
    let photo = wallpaper;
    if (id && id !== wallpaper?.id) {
      if (!settled) commit(next);
      const url = await loadWallpaper(id);
      if (stopped || latest !== next) {
        if (url) backdrop.discard(url);
        return;
      }
      if (url) photo = { id, url };
    }
    return reveal(next, photo);
  }

  async function reveal(next: Look, photo: typeof wallpaper) {
    const update = () => {
      wallpaper = photo;
      commit(next);
    };
    if (revealing(next)) await backdrop.change(update);
    else update();
    settled = true;
  }

  function commit(next: Look) {
    look = next;
    endPreview();
    writeCache(look);
    apply();
    shown = next;
    for (const watcher of watchers) watcher();
  }

  async function loadWallpaper(id: string): Promise<string | null> {
    try {
      return await backdrop.prepare(await client.rpc(wallpaperRpc, { id }));
    } catch (error) {
      console.warn("[material-you] Could not load the background picture", error);
      return null;
    }
  }

  apply();
  const stopMode = onSystemModeChange(apply);
  const stopStates = startWorkspaceStates(client);
  const stopStream = client.subscribe(lookStream, {}, (event) => {
    if (event.look) void show(event.look);
  });

  return () => {
    stopped = true;
    endPreview();
    preview = () => {};
    stopStream();
    stopStates();
    stopMode();
    backdrop.dispose();
    removeTheme();
  };
}
