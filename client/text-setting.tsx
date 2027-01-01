import type { PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Icon, SettingsRow, TextInput } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useMessages } from "./messages";

/** 저장했다는 표시가 떠 있는 시간 */
const SAVED_MS = 2000;

interface Props {
  theme: PluginSurfaceProps["theme"];
  label: string;
  hint: string;
  placeholder?: string;
  value: string;
  /** 저장하기 전에 글을 다듬는다. */
  format?(text: string): string;
  /** 저장할 수 없는 글이면 그 까닭 */
  check?(text: string): string | undefined;
  onSave(text: string): void;
}

/** 글 입력 설정. Enter를 누르거나 칸을 벗어나면 저장한다. `SettingsInput`은 칸을 벗어난 때를 알려 주지 않는다. */
export function TextSetting({ theme: { colors, fontSize }, label, hint, placeholder, value, format, check, onSave }: Props) {
  const { t } = useMessages();
  const [draft, setDraft] = useState<string | null>(null);
  const [problem, setProblem] = useState<string>();
  /** 저장을 맡긴 글. 저장된 값이 이것과 같아지면 끝난 것이다. */
  const [sent, setSent] = useState<string | null>(null);
  const saved = sent !== null && sent === value;
  useEffect(() => {
    if (!saved) return;
    setDraft((text) => (text === value ? null : text));
    const timer = setTimeout(() => setSent(null), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved, value]);

  // Enter를 눌러도 칸을 벗어나므로 여기 한 곳에서만 저장한다.
  const onBlur = () => {
    if (draft === null) return;
    const text = draft.trim();
    const next = format ? format(text) : text;
    const wrong = check?.(next);
    setProblem(wrong);
    if (wrong) return;
    if (next === value) return setDraft(null);
    setDraft(next);
    setSent(next);
    onSave(next);
  };

  return (
    <SettingsRow label={label} hint={hint} error={problem}>
      <View style={{ width: 240, justifyContent: "center" }}>
        <TextInput
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={placeholder}
          placeholderTextColor={colors.foregroundMuted}
          value={draft ?? value}
          onBlur={onBlur}
          onChangeText={(text) => {
            setDraft(text);
            setProblem(undefined);
          }}
          style={{
            height: 36,
            paddingLeft: 12,
            paddingRight: saved ? 34 : 12,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: colors.border,
            backgroundColor: colors.surface2,
            color: colors.foreground,
            fontSize: fontSize?.sm ?? 12,
          }}
        />
        {saved ? (
          <View
            accessibilityRole="image"
            accessibilityLabel={t("saved")}
            style={{ position: "absolute", right: 10, pointerEvents: "none" }}
          >
            <Icon name="Check" size={16} color={colors.accent} />
          </View>
        ) : null}
      </View>
    </SettingsRow>
  );
}
