import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { type GestureResponderEvent, View } from "react-native";
import { useMessages } from "./messages";

// 가로는 색조, 세로는 선명함인 판. 밝기는 글자가 읽히도록 테마가 정하므로 고르지 않는다.

const WIDTH = 320;
const HEIGHT = 140;
const HANDLE = 20;
/** 판에 칠하고 고른 색에 담을 밝기 */
const BRIGHTNESS = 0.85;
const STEP = { hue: 5, vivid: 0.05 };
/** 키보드로 잇달아 바꿀 때 저장을 한 번으로 모으는 시간 */
const KEY_SAVE_MS = 400;

interface Spot {
  /** 0에서 360 */
  hue: number;
  /** 0에서 1 */
  vivid: number;
}

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

function hexOf({ hue, vivid }: Spot): string {
  const channel = (offset: number) => {
    const k = (offset + hue / 60) % 6;
    return BRIGHTNESS * (1 - vivid * Math.max(0, Math.min(k, 4 - k, 1)));
  };
  const hex = (value: number) => Math.round(value * 255).toString(16).padStart(2, "0");
  return `#${[5, 3, 1].map((offset) => hex(channel(offset))).join("")}`.toUpperCase();
}

function spotOf(hex: string): Spot {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
  const top = Math.max(r, g, b);
  const range = top - Math.min(r, g, b);
  if (range === 0) return { hue: 0, vivid: 0 };
  const sixth = top === r ? ((g - b) / range + 6) % 6 : top === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { hue: sixth * 60, vivid: range / top };
}

/** 마지막으로 고른 자리. 회색은 색조를 잃고, 색이 바뀌면 화면이 새로 만들어지므로 밖에 둔다. */
let last = { hex: "", spot: { hue: 0, vivid: 0 } };

interface Props {
  theme: PluginSurfaceProps["theme"];
  value: string;
  onChange(color: string): void;
}

interface KeyPress {
  readonly key?: string;
  readonly nativeEvent?: { readonly key?: string };
  preventDefault?(): void;
}

const RAINBOW = [0, 60, 120, 180, 240, 300, 360].map((hue) => hexOf({ hue, vivid: 1 })).join(", ");
const FACE = `linear-gradient(to bottom, transparent, ${hexOf({ hue: 0, vivid: 0 })}), linear-gradient(to right, ${RAINBOW})`;

export function ColorPicker({ theme: { colors }, value, onChange }: Props) {
  const { t } = useMessages();
  const [draft, setDraft] = useState<Spot | null>(null);
  const [size, setSize] = useState({ width: WIDTH, height: HEIGHT });
  const drag = useRef({ pageX: 0, pageY: 0, x: 0, y: 0, spot: { hue: 0, vivid: 0 } });
  const saving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const spot = draft ?? (last.hex === value ? last.spot : spotOf(value));

  useEffect(() => setDraft(null), [value]);
  useEffect(() => () => clearTimeout(saving.current), []);

  const move = (x: number, y: number) => {
    const next = {
      hue: (clamp(x, size.width) / size.width) * 360,
      vivid: 1 - clamp(y, size.height) / size.height,
    };
    drag.current.spot = next;
    setDraft(next);
  };
  const commit = (next: Spot) => {
    clearTimeout(saving.current);
    const hex = hexOf(next);
    last = { hex, spot: next };
    if (hex !== value) onChange(hex);
  };
  const onGrant = ({ nativeEvent: { pageX, pageY, locationX, locationY } }: GestureResponderEvent) => {
    drag.current = { ...drag.current, pageX, pageY, x: locationX, y: locationY };
    move(locationX, locationY);
  };
  const onMove = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) => {
    const start = drag.current;
    move(start.x + pageX - start.pageX, start.y + pageY - start.pageY);
  };
  const onRelease = () => commit(drag.current.spot);
  const onKeyDown = (event: KeyPress) => {
    const by = {
      ArrowRight: [STEP.hue, 0],
      ArrowLeft: [-STEP.hue, 0],
      ArrowUp: [0, STEP.vivid],
      ArrowDown: [0, -STEP.vivid],
    }[event.nativeEvent?.key ?? event.key ?? ""];
    if (!by) return;
    event.preventDefault?.();
    const next = { hue: clamp(spot.hue + (by[0] ?? 0), 360), vivid: clamp(spot.vivid + (by[1] ?? 0), 1) };
    setDraft(next);
    clearTimeout(saving.current);
    saving.current = setTimeout(() => commit(next), KEY_SAVE_MS);
  };

  return (
    <View
      role="slider"
      aria-label={t("colorPicker")}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(spot.hue)}
      aria-valuetext={hexOf(spot)}
      {...({ tabIndex: 0, onKeyDown } as object)}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}
      onStartShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={onGrant}
      onResponderMove={onMove}
      onResponderRelease={onRelease}
      onResponderTerminate={onRelease}
      style={{
        width: WIDTH,
        maxWidth: "100%",
        height: HEIGHT,
        borderRadius: 12,
        ...({ backgroundImage: FACE, cursor: "crosshair", touchAction: "none", userSelect: "none" } as object),
      }}
    >
      <View
        style={{
          position: "absolute",
          pointerEvents: "none",
          left: (spot.hue / 360) * size.width - HANDLE / 2,
          top: (1 - spot.vivid) * size.height - HANDLE / 2,
          width: HANDLE,
          height: HANDLE,
          borderRadius: HANDLE / 2,
          borderWidth: 3,
          borderColor: "#ffffff",
          backgroundColor: hexOf(spot),
          ...({ boxShadow: `0 0 0 1px ${colors.border}, 0 1px 4px rgba(0, 0, 0, 0.5)` } as object),
        }}
      />
    </View>
  );
}
