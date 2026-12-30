import type { PluginScreenProps, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { Icon, ScrollView, SettingsAction, SettingsCard, SettingsSwitch, SidebarRow } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { useAppearance, type Values } from "./appearance";
import { type Label, useMessages } from "./messages";
import { SettingsSlider } from "./slider";
import { useWallpapers, WallpaperGrid } from "./wallpapers";
import { canPickImages } from "./web";

// 사이드바에서 바로 여는 화면. 자주 바꾸는 것만 두고, 나머지는 설정 화면에 맡긴다.

export const STUDIO = "studio";

const MODES: { label: Label; icon: string; value: Values["mode"] }[] = [
  { label: "auto", icon: "SunMoon", value: "auto" },
  { label: "light", icon: "Sun", value: "light" },
  { label: "dark", icon: "Moon", value: "dark" },
];
const SWATCHES = ["accent", "sidebarSelected", "control", "mutedForeground"] as const;

export function StudioItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="Palette"
      active={currentScreen?.screenId === STUDIO}
      onPress={() => openScreen({ screenId: STUDIO })}
    />
  );
}

interface ChipProps {
  label: string;
  icon: string;
  active?: boolean;
  disabled?: boolean;
  grow?: boolean;
  onPress(): void;
}

/** 설정 화면은 앱에서만 열 수 있어 여는 함수를 밖에서 받는다. */
export function createStudio(openSettings: () => void) {
  return function Studio({ theme, layout }: PluginScreenProps) {
    const { colors } = theme;
    const { t } = useMessages();
    const appearance = useAppearance(theme);
    const ready = appearance.status === "ready" ? appearance : null;
    const library = useWallpapers(ready?.wallpaperId ?? null, (id) => ready?.pickWallpaper(id));
    const page = { flex: 1, backgroundColor: colors.surface0 };
    const small = theme.fontSize?.sm ?? 12;

    if (!ready) {
      return (
        <View style={{ ...page, padding: 24 }}>
          {appearance.status === "failed" ? (
            <SettingsAction
              label={t("loadFailed")}
              error={appearance.error}
              actionLabel={t("reset")}
              onPress={appearance.reset}
            />
          ) : (
            <Text style={{ color: colors.foregroundMuted }}>{t("loading")}</Text>
          )}
        </View>
      );
    }
    const { values, look, selected, save, slider } = ready;
    const palette = look?.[theme.appearance === "light" ? "light" : "dark"];
    const error = library.error ?? ready.error;

    const chip = ({ label, icon, active = false, disabled = false, grow = false, onPress }: ChipProps) => {
      const color = active ? selected.foreground : colors.foreground;
      return (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ selected: active, disabled }}
          disabled={disabled}
          onPress={onPress}
          style={{
            flexGrow: grow ? 1 : 0,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            height: 36,
            paddingHorizontal: 14,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: active ? "transparent" : colors.border,
            backgroundColor: active ? selected.background : "transparent",
            opacity: disabled ? 0.5 : 1,
          }}
        >
          <Icon name={icon} size={16} color={color} />
          <Text style={{ color, fontSize: small }}>{label}</Text>
        </Pressable>
      );
    };
    const group = (title: string, children: ReactNode) => (
      <View style={{ gap: 12 }}>
        <Text accessibilityRole="header" style={{ color: colors.foregroundMuted, fontSize: small }}>
          {title}
        </Text>
        {children}
      </View>
    );
    const row = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;

    return (
      <ScrollView style={page} contentContainerStyle={{ padding: layout.compact ? 16 : 24, gap: 24 }}>
        {group(
          t("wallpaper"),
          <>
            <View style={row}>
              {chip({
                label: library.adding ? t("adding") : t("addImage"),
                icon: "ImagePlus",
                disabled: !canPickImages || library.busy,
                onPress: library.add,
              })}
              {chip({
                label: library.drawing ? t("downloading") : t("random"),
                icon: "Shuffle",
                disabled: library.busy,
                onPress: library.draw,
              })}
            </View>
            {error ? <Text style={{ color: colors.foreground, fontSize: small }}>{error}</Text> : null}
            <WallpaperGrid theme={theme} library={library} />
          </>,
        )}
        {group(
          t("color"),
          <View style={{ ...row, alignItems: "center", gap: 16 }}>
            <View style={row}>
              {MODES.map(({ value, ...mode }) =>
                chip({ ...mode, label: t(mode.label), active: values.mode === value, onPress: () => save({ mode: value }) }),
              )}
            </View>
            {palette ? (
              <View accessibilityLabel={t("currentColors")} style={{ flexDirection: "row" }}>
                {SWATCHES.map((name, index) => (
                  <View
                    key={name}
                    style={{
                      width: 28,
                      height: 28,
                      marginLeft: index ? -8 : 0,
                      borderRadius: 14,
                      borderWidth: 2,
                      borderColor: colors.foregroundMuted,
                      backgroundColor: palette[name],
                    }}
                  />
                ))}
              </View>
            ) : null}
          </View>,
        )}
        {group(
          t("background"),
          <SettingsCard>
            <SettingsSwitch
              label={t("picture")}
              value={values.wallpaper}
              onValueChange={(wallpaper) => save({ wallpaper })}
            />
            {values.wallpaper ? (
              <SettingsSlider {...slider("opacity")} label={t("opacity")} min={30} max={100} unit="%" />
            ) : null}
            {values.wallpaper ? <SettingsSlider {...slider("dim")} label={t("dim")} min={0} max={90} unit="%" /> : null}
            {values.wallpaper ? <SettingsSlider {...slider("blur")} label={t("blur")} min={0} max={60} unit="px" /> : null}
          </SettingsCard>,
        )}
        <View style={row}>{chip({ label: t("moreSettings"), icon: "Settings2", onPress: openSettings })}</View>
      </ScrollView>
    );
  };
}
