import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsRow } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { type GestureResponderEvent, Pressable, Text, View } from "react-native";
import { useMessages } from "./messages";

// Material 3 슬라이더. 굵은 막대와 세로 손잡이로 그리고, 끄는 동안 값을 미리 알린다.

const TRACK = 12;
const HANDLE = 4;
const HANDLE_PRESSED = 2;
const HANDLE_HEIGHT = 28;
/** 손잡이와 막대 사이의 틈 */
const GAP = 4;
const BIG_STEP = 10;
/** 키보드로 잇달아 바꿀 때 저장을 한 번으로 모으는 시간 */
const KEY_SAVE_MS = 400;
/** 저장이 실패하거나 다른 값으로 바뀌었을 때 끌던 값을 거두기까지 기다리는 시간 */
const SETTLE_MS = 3000;

export interface SliderColors {
  active: string;
  track: string;
  onTrack: string;
}

interface Props {
  theme: PluginSurfaceProps["theme"];
  colors: SliderColors;
  label: string;
  hint?: string;
  min: number;
  max: number;
  unit: string;
  /** 정한 값. null이면 자동 */
  value: number | null;
  /** 자동일 때 실제로 쓰이는 값 */
  auto: number;
  /** 끄는 동안의 값 */
  onPreview(value: number): void;
  onCommit(value: number | null): void;
}

interface KeyPress {
  readonly key?: string;
  readonly nativeEvent?: { readonly key?: string };
  preventDefault?(): void;
}

export function SettingsSlider(props: Props) {
  const { t } = useMessages();
  const { theme, colors, label, hint, min, max, unit, value, auto, onPreview, onCommit } = props;
  const [draft, setDraft] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [pressed, setPressed] = useState(false);
  const drag = useRef({ pageX: 0, at: 0, value: 0 });
  const saving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settling = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const shown = draft ?? value ?? auto;
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next)));

  // 저장한 값이 돌아오면 끌던 값을 놓는다.
  useEffect(() => {
    if (!pressed) setDraft(null);
  }, [value]);
  useEffect(
    () => () => {
      clearTimeout(saving.current);
      clearTimeout(settling.current);
    },
    [],
  );

  const change = (next: number) => {
    drag.current.value = next;
    if (next === shown && draft !== null) return;
    setDraft(next);
    onPreview(next);
  };
  const commit = (next: number | null) => {
    clearTimeout(saving.current);
    clearTimeout(settling.current);
    if (next === value) return setDraft(null);
    settling.current = setTimeout(() => setDraft(null), SETTLE_MS);
    onCommit(next);
  };
  const at = (x: number) => clamp(min + ((x - HANDLE / 2) / Math.max(1, width - HANDLE)) * (max - min));

  const onGrant = ({ nativeEvent }: GestureResponderEvent) => {
    setPressed(true);
    drag.current = { pageX: nativeEvent.pageX, at: nativeEvent.locationX, value: shown };
    change(at(nativeEvent.locationX));
  };
  const onMove = ({ nativeEvent }: GestureResponderEvent) =>
    change(at(drag.current.at + nativeEvent.pageX - drag.current.pageX));
  const onRelease = () => {
    setPressed(false);
    commit(drag.current.value);
  };
  const nudge = (by: number) => {
    const next = clamp(shown + by);
    change(next);
    clearTimeout(saving.current);
    saving.current = setTimeout(() => commit(next), KEY_SAVE_MS);
  };
  const onKeyDown = (event: KeyPress) => {
    const key = event.nativeEvent?.key ?? event.key ?? "";
    const by = {
      ArrowRight: 1,
      ArrowUp: 1,
      ArrowLeft: -1,
      ArrowDown: -1,
      PageUp: BIG_STEP,
      PageDown: -BIG_STEP,
      Home: min - max,
      End: max - min,
    }[key];
    if (by === undefined) return;
    event.preventDefault?.();
    nudge(by);
  };

  const handle = pressed ? HANDLE_PRESSED : HANDLE;
  const center = HANDLE / 2 + ((shown - min) / (max - min)) * Math.max(0, width - HANDLE);
  const bar = { position: "absolute", top: (HANDLE_HEIGHT - TRACK) / 2, height: TRACK } as const;
  const isAuto = value === null && draft === null;
  const outer = TRACK / 2;
  const inner = 2;

  return (
    <SettingsRow label={label} hint={hint}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          role="slider"
          aria-label={label}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={shown}
          aria-valuetext={isAuto ? t("autoValue", { value: `${shown}${unit}` }) : `${shown}${unit}`}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={({ nativeEvent }) => nudge(nativeEvent.actionName === "increment" ? 1 : -1)}
          {...({ tabIndex: 0, onKeyDown } as object)}
          onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
          onStartShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={onGrant}
          onResponderMove={onMove}
          onResponderRelease={onRelease}
          onResponderTerminate={onRelease}
          style={{ width: 180, height: HANDLE_HEIGHT, borderRadius: 6, ...({ cursor: "pointer", touchAction: "none", userSelect: "none" } as object) }}
        >
          <View
            style={{
              ...bar,
              pointerEvents: "none",
              left: 0,
              width: Math.max(0, center - HANDLE / 2 - GAP),
              backgroundColor: colors.active,
              borderTopLeftRadius: outer,
              borderBottomLeftRadius: outer,
              borderTopRightRadius: inner,
              borderBottomRightRadius: inner,
            }}
          />
          <View
            style={{
              ...bar,
              pointerEvents: "none",
              left: center + HANDLE / 2 + GAP,
              right: 0,
              backgroundColor: colors.track,
              borderTopLeftRadius: inner,
              borderBottomLeftRadius: inner,
              borderTopRightRadius: outer,
              borderBottomRightRadius: outer,
            }}
          />
          <View
            style={{
              position: "absolute",
              pointerEvents: "none",
              left: center - handle / 2,
              width: handle,
              height: HANDLE_HEIGHT,
              borderRadius: handle / 2,
              backgroundColor: colors.active,
            }}
          />
        </View>
        <Text
          style={{
            width: 44,
            textAlign: "right",
            fontSize: theme.fontSize?.base ?? 14,
            fontVariant: ["tabular-nums"],
            color: theme.colors.foreground,
          }}
        >
          {shown}
          {unit}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("autoFor", { name: label })}
          accessibilityState={{ selected: isAuto }}
          onPress={() => {
            setDraft(null);
            commit(null);
          }}
          style={{
            height: 28,
            paddingHorizontal: 12,
            borderRadius: 14,
            borderWidth: 1,
            justifyContent: "center",
            borderColor: isAuto ? "transparent" : theme.colors.border,
            backgroundColor: isAuto ? colors.track : "transparent",
          }}
        >
          <Text style={{ fontSize: theme.fontSize?.sm ?? 12, color: isAuto ? colors.onTrack : theme.colors.foregroundMuted }}>
            {t("auto")}
          </Text>
        </Pressable>
      </View>
    </SettingsRow>
  );
}
