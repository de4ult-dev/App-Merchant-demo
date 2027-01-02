import { View } from "react-native";

import { dark } from "../../theme/dark";
import { Txt } from "../../ui/Txt";
import { senderInk } from "./sender";

/** A merchant's initial on a dark tint of his sender colour. */
export function Avatar({ id, name, size = 40 }: { id: string | null | undefined; name: string; size?: number }) {
  const ink = senderInk(id);
  return (
    <View style={{ width: size, height: size, flexShrink: 0, borderRadius: size / 2, overflow: "hidden", backgroundColor: dark.card }}>
      {/* The tint sits on a solid circle, so the wallpaper never shows through it. */}
      <View style={{ flex: 1, backgroundColor: `${ink}33`, alignItems: "center", justifyContent: "center" }}>
      <Txt v="label" weight={600} align="center" style={{ color: ink, fontSize: size * 0.42, lineHeight: size * 0.66 }}>{name.trim().slice(0, 1)}</Txt>
      </View>
    </View>
  );
}
