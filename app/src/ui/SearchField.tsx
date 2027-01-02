import { Platform, Pressable, TextInput } from "react-native";
import { useTranslation } from "react-i18next";

import { useIsRTL } from "../state/settings";
import { fontFamily } from "../theme/type";
import { v2 } from "../theme/v2";
import { Icon } from "./Icon";
import { Line } from "./layout";

/** The search pill every list uses. */
export function SearchField({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean }) {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  return (
    <Line gap={8} style={{ height: 46, marginHorizontal: 16, paddingHorizontal: 14, borderRadius: v2.radius.pill, backgroundColor: v2.color.sunken }}>
      <Icon name="search" size={19} color="ink-subtle" />
      <TextInput
        value={value}
        onChangeText={onChange}
        autoFocus={autoFocus}
        placeholder={placeholder}
        placeholderTextColor={v2.color.subtle}
        accessibilityLabel={placeholder}
        keyboardAppearance="dark"
        returnKeyType="search"
        style={[
          { flex: 1, minWidth: 0, height: 46, paddingVertical: 0, fontFamily: fontFamily[400], fontSize: 15, color: v2.color.ink, textAlign: rtl ? "right" : "left" },
          Platform.OS === "web" && ({ outlineStyle: "none" } as object),
        ]}
      />
      {value ? (
        <Pressable onPress={() => onChange("")} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("offers.searchClear")}>
          <Icon name="x" size={18} color="ink-subtle" />
        </Pressable>
      ) : null}
    </Line>
  );
}
