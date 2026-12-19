import { View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

import { colors } from "../theme";

/** Working app mark until there's a logo: an amber tile with a phone. */
export function AppMark({ size = 56 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24">
        <Rect x={6} y={2} width={12} height={20} rx={2.5} stroke={colors["on-accent"]} strokeWidth={2} fill="none" />
        <Path d="M11 18h2" stroke={colors["on-accent"]} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    </View>
  );
}
