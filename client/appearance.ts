import { type PluginSurfaceProps, useSettings, useSubscription } from "@getpaseo/plugin/client";
import { useState } from "react";
import type { z } from "zod";
import { type Look, lookStream, preferences } from "../shared/contracts";
import { useMessages } from "./messages";
import { previewLook } from "./theme";

export type Values = z.infer<(typeof preferences)["schema"]>;

/** 저장한 설정과 지금 모습. 설정 화면과 사이드바에서 여는 화면이 함께 쓴다. */
export function useAppearance(theme: PluginSurfaceProps["theme"]) {
  const { explain } = useMessages();
  const settings = useSettings(preferences);
  const [problem, setProblem] = useState<string | null>(null);
  const [look, setLook] = useState<Look | null>(null);
  useSubscription(lookStream, {}, (event) => {
    setProblem(event.error);
    if (event.look) setLook(event.look);
  });

  if (settings.status === "loading") return { status: "loading" as const };
  if (settings.status !== "ready") {
    return { status: "failed" as const, error: String(settings.error), reset: () => void settings.reset() };
  }
  const { values, revision, saveError } = settings;
  const save = (patch: Partial<Values>) => void settings.save({ ...values, ...patch }, revision);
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
