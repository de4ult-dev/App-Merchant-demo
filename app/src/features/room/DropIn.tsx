import { ReactNode, useLayoutEffect, useState } from "react";
import { Animated, Easing } from "react-native";

/** Timeline row that drops in after a chip switch. The list is inverted: index 0 is the bottom row. */
const DROP_ROWS = 7;
const DROP_WINDOW_MS = 700;
export function DropIn({ index, switchedAt, children }: { index: number; switchedAt: number; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(1));
  useLayoutEffect(() => {
    if (!switchedAt || Date.now() - switchedAt > DROP_WINDOW_MS) return;
    v.setValue(0);
    const delay = index < DROP_ROWS ? (DROP_ROWS - 1 - index) * 55 : 0;
    Animated.timing(v, { toValue: 1, duration: 320, delay, easing: Easing.out(Easing.back(1.2)), useNativeDriver: true }).start();
  }, [switchedAt, index, v]);
  return (
    <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-22, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}
