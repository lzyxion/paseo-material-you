import { useRpc, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, SettingsCard, SettingsRow, SettingsSection } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { Image, Pressable, Text, View } from "react-native";
import {
  addWallpaperRpc,
  listWallpapersRpc,
  randomWallpaperRpc,
  removeWallpaperRpc,
} from "../shared/contracts";
import { useMessages } from "./messages";
import { canPickImages, pickImages } from "./web";

const QUERY = ["material-you", "wallpapers"];

/** 등록한 월페이퍼를 다룬다. `selected`는 지금 쓰는 것이고, 다른 색 원본을 쓰면 null이다. */
export function useWallpapers(selected: string | null, onSelect: (id: string) => void) {
  const { explain } = useMessages();
  const say = (error: Error | null | undefined) => (error ? explain(error.message) : undefined);
  const list = useRpc(listWallpapersRpc);
  const add = useRpc(addWallpaperRpc);
  const random = useRpc(randomWallpaperRpc);
  const remove = useRpc(removeWallpaperRpc);
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: QUERY });
  const items = useQuery({ queryKey: QUERY, queryFn: () => list({}) });
  // 자동으로 바뀌면 목록에 새 이미지가 들어오거나 빠질 수 있다.
  useEffect(() => {
    void client.invalidateQueries({ queryKey: QUERY });
  }, [client, selected]);
  const adding = useMutation({
    mutationFn: async () => {
      let last: string | null = null;
      for (const read of await pickImages()) last = (await add(await read())).id;
      return last;
    },
    onSuccess: (id) => {
      if (id) onSelect(id);
    },
    onSettled: refresh,
  });
  const drawing = useMutation({
    mutationFn: () => random({}),
    onSuccess: ({ id }) => onSelect(id),
    onSettled: refresh,
  });
  const removing = useMutation({ mutationFn: (id: string) => remove({ id }), onSettled: refresh });
  return {
    all: items.data?.items ?? [],
    selected,
    select: onSelect,
    busy: adding.isPending || drawing.isPending,
    adding: adding.isPending,
    drawing: drawing.isPending,
    removing: removing.isPending,
    add: () => adding.mutate(),
    draw: () => drawing.mutate(),
    remove: (id: string) => removing.mutate(id),
    error: say(adding.error ?? drawing.error ?? removing.error ?? items.error),
  };
}
export type Library = ReturnType<typeof useWallpapers>;

/** 미리보기 귀퉁이의 표시 */
const mark = {
  position: "absolute",
  top: 8,
  right: 8,
  width: 26,
  height: 26,
  borderRadius: 13,
  alignItems: "center",
  justifyContent: "center",
} as const;

/** 미리보기 목록. 누르면 바로 적용한다. */
export function WallpaperGrid({
  theme: { colors },
  library: { all, selected, select, remove, removing },
  padding = 0,
}: {
  theme: PluginSurfaceProps["theme"];
  library: Library;
  padding?: number;
}) {
  const { t } = useMessages();
  if (all.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, padding }}>
      {all.map(({ id, thumb }, index) => {
        const active = id === selected;
        return (
          <View key={id} style={{ width: 148 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("applyWallpaper", { number: index + 1 })}
              accessibilityState={{ selected: active }}
              onPress={() => select(id)}
              style={{
                height: 88,
                borderRadius: 10,
                borderWidth: 2,
                borderColor: active ? colors.accent : colors.border,
                backgroundColor: colors.surface2,
                overflow: "hidden",
              }}
            >
              {thumb ? (
                <Image
                  source={{ uri: thumb }}
                  resizeMode="cover"
                  style={{ width: "100%", height: "100%" }}
                />
              ) : null}
            </Pressable>
            {active ? (
              <View
                accessibilityRole="image"
                accessibilityLabel={t("inUse")}
                style={{ ...mark, backgroundColor: colors.accent, pointerEvents: "none" }}
              >
                <Icon name="Check" size={14} color={colors.surface0} />
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("deleteWallpaper", { number: index + 1 })}
                disabled={removing}
                onPress={() => remove(id)}
                style={{ ...mark, backgroundColor: "rgba(0, 0, 0, 0.6)" }}
              >
                <Icon name="Trash2" size={14} color="#ffffff" />
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

interface Props {
  theme: PluginSurfaceProps["theme"];
  /** 지금 쓰는 월페이퍼. 다른 색 원본을 쓰면 null */
  selected: string | null;
  onSelect(id: string): void;
  /** 랜덤 이미지를 받을 주소. 비어 있으면 기본 서비스 */
  randomFrom: string;
  /** 월페이퍼를 읽거나 저장하지 못한 까닭 */
  error?: string | null;
  /** 목록 아래에 이어 붙일 설정 줄 */
  children?: ReactNode;
}

export function Wallpapers({ theme, selected, onSelect, randomFrom, error, children }: Props) {
  const { t } = useMessages();
  const library = useWallpapers(selected, onSelect);
  const { colors, fontSize } = theme;
  const button = (label: string, icon: string, disabled: boolean, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        height: 32,
        paddingHorizontal: 14,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Icon name={icon} size={16} color={colors.foreground} />
      <Text style={{ color: colors.foreground, fontSize: fontSize?.sm ?? 12 }}>{label}</Text>
    </Pressable>
  );

  return (
    <SettingsSection title={t("wallpaper")}>
      <SettingsCard>
        <SettingsRow
          label={t("addWallpaper")}
          hint={`${canPickImages ? t("addHint") : t("addUnavailable")}. ${randomFrom ? t("randomHintCustom") : t("randomHint")}`}
          error={library.error ?? error}
        >
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}>
            {button(library.adding ? t("adding") : t("chooseImage"), "ImagePlus", !canPickImages || library.busy, library.add)}
            {button(library.drawing ? t("downloading") : t("random"), "Shuffle", library.busy, library.draw)}
          </View>
        </SettingsRow>
        <WallpaperGrid theme={theme} library={library} padding={16} />
        {children}
      </SettingsCard>
    </SettingsSection>
  );
}
