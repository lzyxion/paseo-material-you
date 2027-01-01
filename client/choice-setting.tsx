import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { SettingsRow } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";

interface Props<Value extends string> {
  theme: PluginSurfaceProps["theme"];
  /** 고른 단추의 바탕과 글자 */
  selected: { background: string; foreground: string };
  label: string;
  hint?: string;
  error?: string;
  value: Value;
  options: readonly { label: string; value: Value }[];
  onChange(value: Value): void;
}

/** 선택지가 두세 개인 설정. 펼치지 않아도 모두 보이고 한 번에 고른다. 많으면 `SettingsSelect`를 쓴다. */
export function ChoiceSetting<Value extends string>({
  theme: { colors, fontSize },
  selected,
  label,
  hint,
  error,
  value,
  options,
  onChange,
}: Props<Value>) {
  return (
    <SettingsRow label={label} hint={hint} error={error}>
      <View
        role="group"
        aria-label={label}
        style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 }}
      >
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${option.label}`}
              aria-selected={active}
              onPress={() => {
                if (!active) onChange(option.value);
              }}
              style={{
                height: 32,
                justifyContent: "center",
                paddingHorizontal: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: active ? "transparent" : colors.border,
                backgroundColor: active ? selected.background : "transparent",
              }}
            >
              <Text style={{ color: active ? selected.foreground : colors.foreground, fontSize: fontSize?.sm ?? 12 }}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SettingsRow>
  );
}
