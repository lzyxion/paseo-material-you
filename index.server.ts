import { failure } from "./shared/errors";
import { unwatchFile, watchFile } from "node:fs";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { Image } from "./server/image";
import { createLibrary } from "./server/library";
import { buildLook } from "./server/look";
import { fetchRandomImage } from "./server/random";
import { createRotation } from "./server/rotation";
import {
  addWallpaperRpc,
  listWallpapersRpc,
  lookStream,
  preferences,
  randomWallpaperRpc,
  removeWallpaperRpc,
  wallpaperRpc,
  type Look,
} from "./shared/contracts";

const POLL_MS = 1500;
const ROTATION_CHECK_MS = 10_000;

interface State {
  look: Look | null;
  error: string | null;
}

export default async function contribute(server: PluginServerContext) {
  const settings = server.registerSettings(preferences);
  const library = createLibrary(server.dataDir);
  const rotation = await createRotation(server.dataDir, library);
  const listeners = new Set<(state: State) => void>();
  const watched = new Set<string>();
  let state: State = { look: null, error: null };
  let image: Image | null = null;
  let stopped = false;
  let running = false;
  let again = false;

  // 임시 파일로 바꿔치기하는 저장 방식에서도 놓치지 않도록 폴링으로 지켜본다.
  const onChange = () => void refresh();
  function watchOnly(files: Set<string>) {
    for (const file of watched) {
      if (files.has(file)) continue;
      unwatchFile(file, onChange);
      watched.delete(file);
    }
    for (const file of files) {
      if (watched.has(file)) continue;
      watched.add(file);
      watchFile(file, { interval: POLL_MS }, onChange);
    }
  }

  async function refresh(): Promise<void> {
    if (running) {
      again = true;
      return;
    }
    running = true;
    do {
      again = false;
      const files = new Set<string>();
      let next: State;
      try {
        const current = await settings.read();
        if (current.status !== "ready") throw failure("settingsUnreadable");
        const prefs = { ...current.values, libraryId: rotation.currentId(current.values) };
        const built = await buildLook(prefs, library.fileOf, (file) => files.add(file));
        image = built.image;
        next = { look: built.look, error: null };
      } catch (error) {
        // 읽기에 실패하면 마지막으로 성공한 모습을 그대로 둔다.
        const message = error instanceof Error ? error.message : String(error);
        next = { look: state.look, error: message };
        console.error(message);
      }
      if (stopped) return;
      watchOnly(files);
      if (JSON.stringify(next) !== JSON.stringify(state)) {
        state = next;
        for (const listener of listeners) listener(state);
      }
    } while (again);
    running = false;
  }

  async function rotate(): Promise<void> {
    const changed = await rotation.tick(async () => {
      const current = await settings.read();
      return current.status === "ready" && !stopped ? current.values : null;
    });
    if (changed) await refresh();
  }

  const timer = setInterval(() => void rotate(), ROTATION_CHECK_MS);
  const stopSettings = settings.subscribe(() => {
    void refresh();
    void rotate();
  });
  server.handle(lookStream, (_input, { push }) => {
    const listener = (next: State) => void push(next).catch(() => {});
    listeners.add(listener);
    if (state.look || state.error) listener(state);
    return () => {
      listeners.delete(listener);
    };
  });
  server.handle(wallpaperRpc, async ({ id }) => {
    if (!image || image.id !== id) throw failure("wallpaperChanged");
    return image.bytes;
  });
  server.handle(listWallpapersRpc, async () => ({ items: await library.list() }));
  server.handle(addWallpaperRpc, async (bytes) => {
    const { id } = await library.add(bytes);
    return { id };
  });
  server.handle(randomWallpaperRpc, async () => {
    const current = await settings.read();
    const source = current.status === "ready" ? current.values.randomUrl : "";
    const { id } = await library.add(await fetchRandomImage(source));
    return { id };
  });
  server.handle(removeWallpaperRpc, async ({ id }) => {
    const current = await settings.read();
    const used = current.status === "ready" && current.values.source === "library";
    if (used && rotation.currentId(current.values) === id) {
      throw failure("wallpaperInUse");
    }
    await library.remove(id);
    return {};
  });
  void refresh();

  return () => {
    stopped = true;
    clearInterval(timer);
    stopSettings();
    watchOnly(new Set());
  };
}
