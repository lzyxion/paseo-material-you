import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { Library } from "./library";
import type { Preferences } from "./look";
import { fetchRandomImage } from "./random";

const RETRY_MS = 5 * 60_000;

const stateSchema = z.object({
  /** 이 상태가 이어받은 사용자의 선택. 사용자가 새로 고르면 값이 달라져 상태를 버린다. */
  pickedAt: z.number(),
  id: z.string(),
  changedAt: z.number(),
  /** 자동으로 받은 이미지면 true. 다음 이미지로 바뀔 때 지워 디스크에 쌓이지 않게 한다. */
  temporary: z.boolean(),
});
type State = z.infer<typeof stateSchema>;

/** 플러그인은 자기 설정을 고쳐 쓸 수 없어, 자동으로 바꾼 월페이퍼는 따로 기억한다. */
export async function createRotation(dataDir: string, library: Library) {
  const file = path.join(dataDir, "rotation.json");
  let state: State | null = await readFile(file, "utf8")
    .then((text) => stateSchema.parse(JSON.parse(text)))
    .catch(() => null);
  let retryAt = 0;
  let busy = false;

  const stateFor = (prefs: Preferences) => (state?.pickedAt === prefs.pickedAt ? state : null);
  const currentId = (prefs: Preferences) => stateFor(prefs)?.id ?? prefs.libraryId;

  function isDue(prefs: Preferences, now: number): boolean {
    if (prefs.source !== "library" || prefs.rotateMinutes === null || now < retryAt) return false;
    const changedAt = stateFor(prefs)?.changedAt ?? prefs.pickedAt;
    return !currentId(prefs) || now - changedAt >= prefs.rotateMinutes * 60_000;
  }

  async function next(prefs: Preferences): Promise<{ id: string; added: boolean } | null> {
    if (prefs.rotateFrom === "random") return library.add(await fetchRandomImage(prefs.randomUrl));
    const ids = await library.ids();
    const id = ids[(ids.indexOf(currentId(prefs)) + 1) % ids.length];
    return id && id !== currentId(prefs) ? { id, added: false } : null;
  }

  return {
    currentId,

    /** 때가 되었으면 바꾸고 true를 돌려준다. */
    async tick(read: () => Promise<Preferences | null>): Promise<boolean> {
      if (busy) return false;
      busy = true;
      try {
        const prefs = await read();
        if (!prefs || !isDue(prefs, Date.now())) return false;
        const picked = await next(prefs);
        if (!picked) return false;
        // 받는 동안 사용자가 직접 골랐거나 끄면 그 뜻을 따른다.
        const latest = await read();
        if (!latest || latest.pickedAt !== prefs.pickedAt || !isDue(latest, Date.now())) {
          if (picked.added) await library.remove(picked.id);
          return false;
        }
        const previous = stateFor(prefs);
        state = {
          pickedAt: prefs.pickedAt,
          id: picked.id,
          changedAt: Date.now(),
          temporary: picked.added,
        };
        await writeFile(file, JSON.stringify(state));
        if (previous?.temporary && previous.id !== picked.id) await library.remove(previous.id);
        return true;
      } catch (error) {
        retryAt = Date.now() + RETRY_MS;
        console.error(error instanceof Error ? error.message : String(error));
        return false;
      } finally {
        busy = false;
      }
    },
  };
}
