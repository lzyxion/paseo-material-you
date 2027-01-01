import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, SettingsRow } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { HEX } from "../shared/contracts";
import { ColorPicker } from "./color-picker";
import { useMessages } from "./messages";
import { TextSetting } from "./text-setting";

/** 색상환을 고르게 도는 색. 테마는 색조와 선명함만 가져가므로 밝기 차이는 두지 않는다. */
const SWATCHES = ["#C2415D", "#C4512D", "#B26A00", "#7A7A00", "#2E8540", "#00857A", "#0077B6", "#3F6BD6", "#6750A4", "#A13E97"];
const SIZE = 28;
const RAINBOW = "conic-gradient(#e5484d, #e5a000, #5bb95b, #00a3a3, #3f6bd6, #a13e97, #e5484d)";
/** 선택기의 색 판은 웹의 그러데이션으로 그린다. 모바일에서는 견본과 색 코드로 고른다. */
const canPick = Platform.OS === "web";
/** 선택기를 펼쳤는지. 색이 바뀌면 Paseo가 이 화면을 새로 만들므로 화면 밖에 둔다. */
let lastOpen = false;

interface Props {
  theme: PluginSurfaceProps["theme"];
  value: string;
  onChange(color: string): void;
}

/** 테마를 만들 색 하나. 견본에서 고르거나 코드를 적는다. */
export function ColorSetting({ theme, value, onChange }: Props) {
  const { t } = useMessages();
  const { colors } = theme;
  const [open, setOpen] = useState(lastOpen);
  const toggle = () => {
    lastOpen = !open;
    setOpen(!open);
  };
  const circle = (active: boolean) =>
    ({
      width: SIZE,
      height: SIZE,
      borderRadius: SIZE / 2,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: active ? 2 : 0,
      borderColor: colors.foreground,
    }) as const;
  const custom = !SWATCHES.includes(value);
  return (
    <>
      <SettingsRow label={t("pickedColor")} hint={t("pickedColorHint")}>
        <View
          role="group"
          aria-label={t("pickedColor")}
          style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}
        >
          {SWATCHES.map((color) => {
            const active = color === value;
            return (
              <Pressable
                key={color}
                accessibilityRole="button"
                accessibilityLabel={`${t("pickedColor")}: ${color}`}
                aria-selected={active}
                onPress={() => {
                  if (!active) onChange(color);
                }}
                style={{ ...circle(active), backgroundColor: color }}
              >
                {active ? <Icon name="Check" size={14} color="#ffffff" /> : null}
              </Pressable>
            );
          })}
          {canPick ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("colorPicker")}
              aria-expanded={open}
              aria-selected={custom}
              onPress={toggle}
              style={{ ...circle(custom), ...({ backgroundImage: RAINBOW } as object) }}
            >
              <Icon name={custom ? "Check" : "Plus"} size={14} color="#ffffff" />
            </Pressable>
          ) : null}
        </View>
      </SettingsRow>
      {canPick && open ? (
        <SettingsRow label={t("colorPicker")} hint={t("colorPickerHint")}>
          <ColorPicker theme={theme} value={value} onChange={onChange} />
        </SettingsRow>
      ) : null}
      <TextSetting
        theme={theme}
        label={t("colorCode")}
        hint={t("colorCodeHint")}
        placeholder="#6750A4"
        value={value}
        format={(text) => `#${text.replace(/^#/, "").toUpperCase()}`}
        check={(text) => (HEX.test(text) ? undefined : t("colorCodeBad"))}
        onSave={onChange}
      />
    </>
  );
}
