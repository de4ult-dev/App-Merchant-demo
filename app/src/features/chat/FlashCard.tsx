import { ReactNode } from "react";
import { Animated, View } from "react-native";

import { dark } from "../../theme/dark";
import { useFlash } from "./Bubble";

/** An offer card in the room. Its glow lies behind it, so lighting up moves nothing. */
export function FlashCard({ on, children }: { on: boolean; children: ReactNode }) {
  const glow = useFlash(on);
  return (
    <View style={{ width: 300, flexShrink: 1 }}>
      <Animated.View pointerEvents="none" style={{ position: "absolute", top: -4, bottom: -4, left: -4, right: -4, borderRadius: 20, backgroundColor: dark.accentSoft, opacity: glow }} />
      {children}
    </View>
  );
}
