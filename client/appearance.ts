import { type PluginSurfaceProps, useSettings, useSubscription } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { z } from "zod";
import { lookStream, preferences } from "../shared/contracts";
import { useMessages } from "./messages";
import { onShownLook, previewLook, shownLook } from "./theme";

export type Values = z.infer<(typeof preferences)["schema"]>;

/** 저장한 값이 화면에 들어오기를 기다려 주는 시간 */
const RENDER_MS = 1000;
/** 저장해도 모습이 달라지지 않을 때, 고른 표시를 그만 붙들고 보여 주는 시간 */
const HOLD_MS = 800;

/** 화면의 색을 바꾸는 설정. 고른 표시가 색보다 먼저 움직이지 않게, 새 색이 칠해질 때 함께 바꾼다. */
type Face = Pick<Values, "mode" | "source" | "pickColor" | "color">;
const faceOf = ({ mode, source, pickColor, color }: Values): Face => ({ mode, source, pickColor, color });

/** 저장한 설정과 지금 모습. 설정 화면과 사이드바에서 여는 화면이 함께 쓴다. */
export function useAppearance(theme: PluginSurfaceProps["theme"]) {
  const { explain } = useMessages();
  const settings = useSettings(preferences);
  const [problem, setProblem] = useState<string | null>(null);
  const look = useSyncExternalStore(onShownLook, shownLook, shownLook);
  const [held, setHeld] = useState<{ face: Face; look: typeof look } | null>(null);
  const latest = useRef(settings);
  latest.current = settings;
  const queue = useRef(Promise.resolve());
  /** 지금 고른 것으로 보이는 값 */
  const shownFace = useRef<Face>({ mode: "auto", source: "library", pickColor: false, color: "" });
  useSubscription(lookStream, {}, (event) => {
    setProblem(event.error);
    if (event.error) setHeld(null);
  });
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => setHeld(null), HOLD_MS);
    return () => clearTimeout(timer);
  }, [held]);

  if (settings.status === "loading") return { status: "loading" as const };
  if (settings.status !== "ready") {
    return { status: "failed" as const, error: String(settings.error), reset: () => void settings.reset() };
  }
  const { saveError } = settings;
  const values: Values = held && held.look === look ? { ...settings.values, ...held.face } : settings.values;
  shownFace.current = faceOf(values);
  /** 앞의 저장이 끝나기 전에 또 저장하면 Paseo가 거절한다. 차례를 기다려 그때의 값에 더한다. */
  const save = (patch: Partial<Values>) => {
    queue.current = queue.current.then(async () => {
      const now = latest.current;
      if (now.status !== "ready") return;
      const next = { ...now.values, ...patch };
      if (JSON.stringify(next) === JSON.stringify(now.values)) return;
      if (JSON.stringify(faceOf(next)) !== JSON.stringify(faceOf(now.values))) {
        setHeld({ face: shownFace.current, look: shownLook() });
      }
      if (!(await now.save(next, now.revision))) return setHeld(null);
      // 저장된 값이 화면에 들어와야 다음 저장이 그 값을 읽는다. 화면을 닫았으면 들어오지 않는다.
      const until = Date.now() + RENDER_MS;
      const arrived = () => latest.current.status !== "ready" || latest.current.revision !== now.revision;
      while (!arrived() && Date.now() < until) await new Promise((done) => setTimeout(done, 10));
    });
  };
  const roles = look?.roles[theme.appearance === "light" ? "light" : "dark"];
  /** 고른 항목의 바탕과 글자 */
  const selected = {
    background: roles?.secondaryContainer ?? theme.colors.surface2,
    foreground: roles?.onSecondaryContainer ?? theme.colors.foreground,
  };
  return {
    status: "ready" as const,
    values,
    look,
    selected,
    save,
    error: saveError ? String(saveError) : problem && explain(problem),
    pickWallpaper: (libraryId: string) => save({ source: "library", libraryId, pickedAt: Date.now() }),
    /** 지금 쓰는 월페이퍼. 다른 색 원본을 쓰면 null */
    wallpaperId: values.source === "library" ? (look?.libraryId ?? values.libraryId) : null,
    slider: (name: "opacity" | "dim" | "blur") => ({
      theme,
      colors: { active: theme.colors.accent, track: selected.background, onTrack: selected.foreground },
      value: values[name],
      auto: look?.[name] ?? (name === "opacity" ? 85 : 0),
      onPreview: (value: number) => previewLook({ [name]: value }),
      onCommit: (value: number | null) => save({ [name]: value }),
    }),
  };
}
