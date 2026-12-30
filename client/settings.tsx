import { type PluginSurfaceProps, useSettings, useSubscription } from "@getpaseo/plugin/client";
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
import type { z } from "zod";
import { type Look, lookStream, preferences } from "../shared/contracts";
import { SettingsSlider } from "./slider";
import { previewLook } from "./theme";
import { Wallpapers } from "./wallpapers";

type Values = z.infer<(typeof preferences)["schema"]>;

const SOURCES = [
  { label: "Windows 바탕화면", value: "windows" },
  { label: "등록한 월페이퍼", value: "library" },
  { label: "이미지 파일 경로", value: "image" },
  { label: "테마 파일 (TOML)", value: "file" },
];
const MODES = [
  { label: "자동", value: "auto" },
  { label: "라이트", value: "light" },
  { label: "다크", value: "dark" },
];
const SIDEBARS = [
  { label: "감싸기", value: "hug" },
  { label: "타일", value: "tile" },
];
const INTERVALS = [
  { label: "끔", value: "off" },
  { label: "10분마다", value: "10" },
  { label: "30분마다", value: "30" },
  { label: "1시간마다", value: "60" },
  { label: "3시간마다", value: "180" },
  { label: "6시간마다", value: "360" },
  { label: "하루마다", value: "1440" },
];
const ROTATE_FROM = [
  { label: "등록한 월페이퍼", value: "library" },
  { label: "랜덤 월페이퍼", value: "random" },
];
export function AppearanceSettings({ theme }: PluginSurfaceProps) {
  const settings = useSettings(preferences);
  const [draftPath, setDraftPath] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [look, setLook] = useState<Look | null>(null);
  useSubscription(lookStream, {}, (event) => {
    setProblem(event.error);
    if (event.look) setLook(event.look);
  });

  if (settings.status === "loading") {
    return <Text style={{ color: theme.colors.foregroundMuted }}>불러오는 중</Text>;
  }
  if (settings.status !== "ready") {
    return (
      <SettingsCard>
        <SettingsAction
          label="설정을 읽지 못했습니다"
          error={String(settings.error)}
          actionLabel="초기화"
          onPress={() => void settings.reset()}
        />
      </SettingsCard>
    );
  }
  const { values, revision, saveError } = settings;
  const save = (patch: Partial<Values>) => void settings.save({ ...values, ...patch }, revision);
  const rotating = values.source === "library" && values.rotateMinutes !== null;
  const usesPath = values.source === "image" || values.source === "file";
  const roles = look?.roles[theme.appearance === "light" ? "light" : "dark"];
  const slider = (name: "opacity" | "dim" | "blur") => ({
    theme,
    colors: {
      active: theme.colors.accent,
      track: roles?.secondaryContainer ?? theme.colors.surface2,
      onTrack: roles?.onSecondaryContainer ?? theme.colors.foreground,
    },
    value: values[name],
    auto: look?.[name] ?? (name === "opacity" ? 85 : 0),
    onPreview: (value: number) => previewLook({ [name]: value }),
    onCommit: (value: number | null) => save({ [name]: value }),
  });
  const error = saveError ? String(saveError) : problem;

  return (
    <>
      <Wallpapers
        theme={theme}
        selected={values.source === "library" ? (look?.libraryId ?? values.libraryId) : null}
        onSelect={(libraryId) => save({ source: "library", libraryId, pickedAt: Date.now() })}
      >
        <SettingsSelect
          label="자동으로 바꾸기"
          hint="켜면 색 원본이 등록한 월페이퍼로 바뀝니다"
          value={rotating ? String(values.rotateMinutes) : "off"}
          options={INTERVALS}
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
            label="바꿀 이미지"
            hint={
              values.rotateFrom === "random"
                ? "자동으로 받은 이미지는 다음 이미지로 바뀔 때 지워집니다. 미리보기를 누르면 계속 보관합니다"
                : "등록한 이미지를 차례로 돌려 씁니다. 두 장 이상 필요합니다"
            }
            value={values.rotateFrom}
            options={ROTATE_FROM}
            onValueChange={(from) => save({ rotateFrom: from as Values["rotateFrom"] })}
          />
        ) : null}
      </Wallpapers>
      <SettingsSection title="색">
        <SettingsCard>
          <SettingsSelect
            label="색 원본"
            hint="뽑은 색은 모양 설정의 Material You 테마에 들어갑니다"
            error={error ?? undefined}
            value={values.source}
            options={SOURCES}
            onValueChange={(source) => save({ source: source as Values["source"] })}
          />
          {!usesPath ? null : (
            <SettingsInput
              label="파일 경로"
              hint="절대 경로로 적습니다"
              initialValue={values.path}
              onChangeText={setDraftPath}
            />
          )}
          {!usesPath ? null : (
            <SettingsAction
              label="경로 적용"
              actionLabel="저장"
              disabled={draftPath === null || draftPath.trim() === values.path}
              onPress={() => save({ path: (draftPath ?? values.path).trim() })}
            />
          )}
          <SettingsSelect
            label="밝기"
            hint="자동은 테마 파일의 밝기를 따르고, 없으면 시스템을 따릅니다"
            value={values.mode}
            options={MODES}
            onValueChange={(mode) => save({ mode: mode as Values["mode"] })}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="꾸밈 (데스크톱과 웹)">
        <SettingsCard>
          <SettingsSwitch
            label="배경 사진"
            hint="작업 화면 뒤에 사진을 깝니다"
            value={values.wallpaper}
            onValueChange={(wallpaper) => save({ wallpaper })}
          />
          <SettingsSlider
            {...slider("opacity")}
            label="패널 불투명도"
            hint="낮출수록 작업 영역에 사진이 더 비칩니다"
            min={30}
            max={100}
            unit="%"
          />
          <SettingsSlider
            {...slider("dim")}
            label="어둡게"
            hint="사진 위에 덮는 검정의 진하기입니다"
            min={0}
            max={90}
            unit="%"
          />
          <SettingsSlider {...slider("blur")} label="흐리게" hint="사진의 무늬를 흐립니다" min={0} max={60} unit="px" />
          <SettingsSwitch
            label="타일 간격"
            hint="분할 칸 사이를 띄우고 모서리를 둥글게 합니다"
            value={values.tiles}
            onValueChange={(tiles) => save({ tiles })}
          />
          <SettingsSelect
            label="사이드바 모양"
            hint="감싸기는 좌우 사이드바와 제목 줄을 이어 작업 영역을 곡선으로 두릅니다"
            value={values.sidebar}
            options={SIDEBARS}
            onValueChange={(sidebar) => save({ sidebar: sidebar as Values["sidebar"] })}
          />
          <SettingsSwitch
            label="접으면 아이콘만 남기기"
            hint="끄면 사이드바를 접을 때 완전히 숨깁니다"
            value={values.rail}
            onValueChange={(rail) => save({ rail })}
          />
        </SettingsCard>
      </SettingsSection>
    </>
  );
}
