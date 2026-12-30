import { failure } from "../shared/errors";
import { access, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import jpeg from "jpeg-js";
import type { WallpaperItem } from "../shared/contracts";
import { decodeImage, formatOf, imageId } from "./image";
import { shrink } from "./palette";

const NAME = /^[0-9a-f]{12}\.(jpg|png)$/;
const THUMB_SIZE = 360;

export type Library = ReturnType<typeof createLibrary>;

/** 등록한 월페이퍼의 사본을 플러그인 폴더에 보관한다. 원본 파일을 옮기거나 지워도 남는다. */
export function createLibrary(dataDir: string) {
  const dir = path.join(dataDir, "wallpapers");
  const thumbOf = (id: string) => path.join(dir, `${id}.thumb`);

  function fileOf(id: string): string {
    if (!NAME.test(id)) throw failure("pickWallpaper");
    return path.join(dir, id);
  }

  /** 최근에 등록한 것부터 */
  async function ids(): Promise<string[]> {
    const names = await readdir(dir).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    const files = await Promise.all(
      names
        .filter((name) => NAME.test(name))
        .map(async (id) => ({ id, time: (await stat(fileOf(id))).mtimeMs })),
    );
    return files.sort((a, b) => b.time - a.time).map(({ id }) => id);
  }

  return {
    fileOf,
    ids,

    /** 이미 있던 이미지면 `added`가 false다. */
    async add(input: Uint8Array): Promise<{ id: string; added: boolean }> {
      const bytes = Buffer.from(input);
      const format = formatOf(bytes);
      if (format !== "jpeg" && format !== "png") throw failure("addFormat");
      const thumb = jpeg.encode(shrink(decodeImage(bytes), THUMB_SIZE), 80).data;
      const id = `${imageId(bytes)}.${format === "png" ? "png" : "jpg"}`;
      await mkdir(dir, { recursive: true });
      const existed = await access(fileOf(id)).then(
        () => true,
        () => false,
      );
      if (existed) return { id, added: false };
      await writeFile(thumbOf(id), thumb);
      await writeFile(fileOf(id), bytes);
      return { id, added: true };
    },

    async list(): Promise<WallpaperItem[]> {
      return Promise.all(
        (await ids()).map(async (id) => {
          const thumb = await readFile(thumbOf(id), "base64").catch(() => null);
          return { id, thumb: thumb && `data:image/jpeg;base64,${thumb}` };
        }),
      );
    },

    async remove(id: string): Promise<void> {
      await rm(fileOf(id), { force: true });
      await rm(thumbOf(id), { force: true });
    },
  };
}
