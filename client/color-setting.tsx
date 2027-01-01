import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, SettingsRow } from "@getpaseo/plugin/client/ui";
import { Pressable, View } from "react-native";
import { HEX } from "../shared/contracts";
import { useMessages } from "./messages";
import { TextSetting } from "./text-setting";

/** 색상환을 고르게 도는 색. 테마는 색조와 선명함만 가져가므로 밝기 차이는 두지 않는다. */
const SWATCHES = ["#C2415D", "#C4512D", "#B26A00", "#7A7A00", "#2E8540", "#00857A", "#0077B6", "#3F6BD6", "#6750A4", "#A13E97"];
const SIZE = 28;

interface Props {
  theme: PluginSurfaceProps["theme"];
  value: string;
  onChange(color: string): void;
}

/** 테마를 만들 색 하나. 견본에서 고르거나 코드를 적는다. */
export function ColorSetting({ theme, value, onChange }: Props) {
  const { t } = useMessages();
  const { colors } = theme;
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
                style={{
                  width: SIZE,
                  height: SIZE,
                  borderRadius: SIZE / 2,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: color,
                  borderWidth: active ? 2 : 0,
                  borderColor: colors.foreground,
                }}
              >
                {active ? <Icon name="Check" size={14} color="#ffffff" /> : null}
              </Pressable>
            );
          })}
        </View>
      </SettingsRow>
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
