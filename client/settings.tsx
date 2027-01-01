import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Text } from "react-native";
import { useAppearance, type Values } from "./appearance";
import { ChoiceSetting } from "./choice-setting";
import { type Label, useMessages } from "./messages";
import { SettingsSlider } from "./slider";
import { TextSetting } from "./text-setting";
import { Wallpapers } from "./wallpapers";

type Choices = { label: Label; value: string }[];
const SOURCES: Choices = [
  { label: "yourWallpapers", value: "library" },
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
const URL_PATTERN = /^https?:\/\/[^\s/@]+(\/\S*|\?\S*)?$/i;

/**
 * 고급 묶음을 직접 여닫은 것. 그 전에는 테마 파일을 쓸 때만 열려 있다.
 * 색이 바뀌면 Paseo가 이 화면을 새로 만들므로 화면 밖에 둔다.
 */
let lastOpened: boolean | null = null;

export function AppearanceSettings({ theme }: PluginSurfaceProps) {
  const { t, options } = useMessages();
  const settings = useAppearance(theme);
  const [opened, setOpened] = useState(lastOpened);
  const open = (next: boolean) => {
    lastOpened = next;
    setOpened(next);
  };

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
  const fromFile = values.source === "file";
  const advanced = opened ?? fromFile;

  return (
    <>
      <Wallpapers
        theme={theme}
        selected={settings.wallpaperId}
        onSelect={settings.pickWallpaper}
        randomFrom={values.randomUrl}
        error={fromFile ? null : error}
      >
        <SettingsSelect
          label={t("rotate")}
          hint={fromFile ? t("rotateHint") : undefined}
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
          <ChoiceSetting
            theme={theme}
            selected={settings.selected}
            label={t("rotateFrom")}
            hint={
              values.rotateFrom === "random"
                ? t("rotateFromRandom")
                : t("rotateFromLibrary")
            }
            value={values.rotateFrom}
            options={options(ROTATE_FROM)}
            onChange={(from) => save({ rotateFrom: from as Values["rotateFrom"] })}
          />
        ) : null}
      </Wallpapers>
      <SettingsSection title={t("colorAndBackground")}>
        <SettingsCard>
          <ChoiceSetting
            theme={theme}
            selected={settings.selected}
            label={t("brightness")}
            hint={t("brightnessHint")}
            value={values.mode}
            options={options(MODES)}
            onChange={(mode) => save({ mode: mode as Values["mode"] })}
          />
          <SettingsSlider
            {...slider("opacity")}
            label={t("opacity")}
            hint={t("opacityHint")}
            min={30}
            max={100}
            unit="%"
          />
          <SettingsSlider {...slider("dim")} label={t("dim")} hint={t("dimHint")} min={0} max={90} unit="%" />
          <SettingsSlider {...slider("blur")} label={t("blur")} hint={t("blurHint")} min={0} max={60} unit="px" />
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
          <ChoiceSetting
            theme={theme}
            selected={settings.selected}
            label={t("sidebar")}
            hint={t("sidebarHint")}
            value={values.sidebar}
            options={options(SIDEBARS)}
            onChange={(sidebar) => save({ sidebar: sidebar as Values["sidebar"] })}
          />
          <SettingsSwitch
            label={t("rail")}
            hint={t("railHint")}
            value={values.rail}
            onValueChange={(rail) => save({ rail })}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title={t("advanced")}>
        <SettingsCard>
          <SettingsAction
            label={t("advancedLabel")}
            error={fromFile && !advanced ? (error ?? undefined) : undefined}
            actionLabel={advanced ? t("collapse") : t("expand")}
            onPress={() => open(!advanced)}
          />
          {!advanced ? null : (
            <TextSetting
              theme={theme}
              label={t("randomUrl")}
              hint={t("randomUrlHint")}
              placeholder="https://picsum.photos/2560/1440"
              value={values.randomUrl}
              check={(url) => (url === "" || URL_PATTERN.test(url) ? undefined : t("randomUrlBad"))}
              onSave={(randomUrl) => save({ randomUrl })}
            />
          )}
          {!advanced ? null : (
            <ChoiceSetting
              theme={theme}
              selected={settings.selected}
              label={t("source")}
              hint={t("sourceHint")}
              error={fromFile ? (error ?? undefined) : undefined}
              value={values.source}
              options={options(SOURCES)}
              onChange={(source) => {
                open(true);
                save({ source: source as Values["source"] });
              }}
            />
          )}
          {advanced && fromFile ? (
            <TextSetting
              theme={theme}
              label={t("path")}
              hint={t("pathHint")}
              value={values.path}
              onSave={(path) => save({ path })}
            />
          ) : null}
        </SettingsCard>
      </SettingsSection>
    </>
  );
}
