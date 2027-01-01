import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsInput,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text } from "react-native";
import { useAppearance, type Values } from "./appearance";
import { type Label, useMessages } from "./messages";
import { SettingsSlider } from "./slider";
import { Wallpapers } from "./wallpapers";

type Choices = { label: Label; value: string }[];
const SOURCES: Choices = [
  { label: "yourWallpapers", value: "library" },
  { label: "sourceImage", value: "image" },
  { label: "sourceFile", value: "file" },
];
const MODES: Choices = [
  { label: "auto", value: "auto" },
  { label: "light", value: "light" },
  { label: "dark", value: "dark" },
];
const SIDEBARS: Choices = [
  { label: "wrap", value: "hug" },
  { label: "tile", value: "tile" },
];
const INTERVALS: Choices = [
  { label: "off", value: "off" },
  { label: "every10m", value: "10" },
  { label: "every30m", value: "30" },
  { label: "every1h", value: "60" },
  { label: "every3h", value: "180" },
  { label: "every6h", value: "360" },
  { label: "every1d", value: "1440" },
];
const ROTATE_FROM: Choices = [
  { label: "yourWallpapers", value: "library" },
  { label: "randomWallpaper", value: "random" },
];
export function AppearanceSettings({ theme }: PluginSurfaceProps) {
  const { t, options } = useMessages();
  const settings = useAppearance(theme);
  const [draftPath, setDraftPath] = useState<string | null>(null);
  const [draftUrl, setDraftUrl] = useState<string | null>(null);

  if (settings.status === "loading") {
    return <Text style={{ color: theme.colors.foregroundMuted }}>{t("loading")}</Text>;
  }
  if (settings.status === "failed") {
    return (
      <SettingsCard>
        <SettingsAction
          label={t("loadFailed")}
          error={settings.error}
          actionLabel={t("reset")}
          onPress={settings.reset}
        />
      </SettingsCard>
    );
  }
  const { values, save, slider, error } = settings;
  const rotating = values.source === "library" && values.rotateMinutes !== null;
  const nextUrl = (draftUrl ?? values.randomUrl).trim();
  const badUrl = nextUrl !== "" && !/^https?:\/\/[^\s/@]+(\/\S*|\?\S*)?$/i.test(nextUrl);
  const usesPath = values.source === "image" || values.source === "file";

  return (
    <>
      <Wallpapers
        theme={theme}
        selected={settings.wallpaperId}
        onSelect={settings.pickWallpaper}
        randomFrom={values.randomUrl}
      >
        <SettingsSelect
          label={t("rotate")}
          hint={t("rotateHint")}
          value={rotating ? String(values.rotateMinutes) : "off"}
          options={options(INTERVALS)}
          onValueChange={(value) =>
            save(
              value === "off"
                ? { rotateMinutes: null }
                : { rotateMinutes: Number(value), source: "library" },
            )
          }
        />
        {rotating ? (
          <SettingsSelect
            label={t("rotateFrom")}
            hint={
              values.rotateFrom === "random"
                ? t("rotateFromRandom")
                : t("rotateFromLibrary")
            }
            value={values.rotateFrom}
            options={options(ROTATE_FROM)}
            onValueChange={(from) => save({ rotateFrom: from as Values["rotateFrom"] })}
          />
        ) : null}
        <SettingsInput
          label={t("randomUrl")}
          hint={t("randomUrlHint")}
          error={badUrl ? t("randomUrlBad") : undefined}
          placeholder="https://picsum.photos/2560/1440"
          initialValue={values.randomUrl}
          onChangeText={setDraftUrl}
        />
        <SettingsAction
          label={t("applyUrl")}
          hint={t("applyUrlHint")}
          actionLabel={t("save")}
          disabled={badUrl || nextUrl === values.randomUrl}
          onPress={() => save({ randomUrl: nextUrl })}
        />
      </Wallpapers>
      <SettingsSection title={t("color")}>
        <SettingsCard>
          <SettingsSelect
            label={t("brightness")}
            hint={t("brightnessHint")}
            value={values.mode}
            options={options(MODES)}
            onValueChange={(mode) => save({ mode: mode as Values["mode"] })}
          />
          <SettingsSelect
            label={t("source")}
            hint={t("sourceHint")}
            error={error ?? undefined}
            value={values.source}
            options={options(SOURCES)}
            onValueChange={(source) => save({ source: source as Values["source"] })}
          />
          {!usesPath ? null : (
            <SettingsInput
              label={t("path")}
              hint={t("pathHint")}
              initialValue={values.path}
              onChangeText={setDraftPath}
            />
          )}
          {!usesPath ? null : (
            <SettingsAction
              label={t("applyPath")}
              actionLabel={t("save")}
              disabled={draftPath === null || draftPath.trim() === values.path}
              onPress={() => save({ path: (draftPath ?? values.path).trim() })}
            />
          )}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={`${t("background")} (${t("desktopAndWeb")})`}>
        <SettingsCard>
          <SettingsSwitch
            label={t("picture")}
            hint={t("pictureHint")}
            value={values.wallpaper}
            onValueChange={(wallpaper) => save({ wallpaper })}
          />
          {values.wallpaper ? (
            <SettingsSlider
              {...slider("opacity")}
              label={t("opacity")}
              hint={t("opacityHint")}
              min={30}
              max={100}
              unit="%"
            />
          ) : null}
          {values.wallpaper ? (
            <SettingsSlider
              {...slider("dim")}
              label={t("dim")}
              hint={t("dimHint")}
              min={0}
              max={90}
              unit="%"
            />
          ) : null}
          {values.wallpaper ? (
            <SettingsSlider {...slider("blur")} label={t("blur")} hint={t("blurHint")} min={0} max={60} unit="px" />
          ) : null}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={`${t("layout")} (${t("desktopAndWeb")})`}>
        <SettingsCard>
          <SettingsSwitch
            label={t("tiles")}
            hint={t("tilesHint")}
            value={values.tiles}
            onValueChange={(tiles) => save({ tiles })}
          />
          <SettingsSelect
            label={t("sidebar")}
            hint={t("sidebarHint")}
            value={values.sidebar}
            options={options(SIDEBARS)}
            onValueChange={(sidebar) => save({ sidebar: sidebar as Values["sidebar"] })}
          />
          <SettingsSwitch
            label={t("rail")}
            hint={t("railHint")}
            value={values.rail}
            onValueChange={(rail) => save({ rail })}
          />
        </SettingsCard>
      </SettingsSection>
    </>
  );
}
