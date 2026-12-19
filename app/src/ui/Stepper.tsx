import { Pressable, View } from "react-native";

import { colors, radius } from "../theme";
import { Icon } from "./Icon";
import { Txt } from "./Txt";

/** − n + : numbers stay left-to-right in both languages. */
export function Stepper({ value, onChange, min = 1, max = 999 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const btn = (icon: "minus" | "plus", next: number, disabled: boolean) => (
    <Pressable disabled={disabled} onPress={() => onChange(next)} style={{ width: 44, height: 48, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : 1 }}>
      <Icon name={icon} color="primary" />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", direction: "ltr", alignItems: "center", height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors["border-strong"] }}>
      {btn("minus", value - 1, value <= min)}
      <Txt v="price-row" ltr align="center" style={{ minWidth: 32 }}>{String(value)}</Txt>
      {btn("plus", value + 1, value >= max)}
    </View>
  );
}
