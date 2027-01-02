import { StyleSheet, View } from "react-native";
import Svg, { Defs, G, Path, Pattern, Rect } from "react-native-svg";

import { dark } from "../../theme/dark";

const TILE = 168;

/** Phone-shop doodles: phone, tag, bolt, SIM, headphones, battery, charger and a box. */
const DOODLES: { d: string; at: string }[] = [
  { d: "M3 0h12a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3zM7 26h4", at: "translate(16 12) rotate(-12)" },
  { d: "M0 0h11l12 12-11 11L0 11zM5.5 5.5h.1", at: "translate(72 10) rotate(8)" },
  { d: "M9 0L0 13h7l-2 10 10-14H8z", at: "translate(132 18) rotate(10)" },
  { d: "M0 0h11l6 6v16H0zM4 11h9v7H4z", at: "translate(44 62) rotate(14)" },
  { d: "M0 14a11 11 0 0 1 22 0M0 14h5v8H0zM17 14h5v8h-5z", at: "translate(98 62) rotate(-10)" },
  { d: "M0 0h22v12H0zM22 4h3v4h-3M4 4v4M9 4v4", at: "translate(8 104) rotate(-8)" },
  { d: "M4 0v6M12 0v6M0 6h16v6a8 8 0 0 1-16 0zM8 20v8", at: "translate(140 88) rotate(16)" },
  { d: "M0 6l12-6 12 6v14l-12 6-12-6zM0 6l12 6 12-6M12 12v14", at: "translate(72 118) rotate(6)" },
  { d: "M0 7l5 5L15 0", at: "translate(126 138)" },
  { d: "M0 0h.1M8 6h.1M2 12h.1", at: "translate(34 144)" },
];

/** The tinted page behind a thread. Sits under the list and never takes a touch. */
export function Wallpaper() {
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { backgroundColor: dark.wallpaper }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="chat-doodles" patternUnits="userSpaceOnUse" width={TILE} height={TILE}>
            {DOODLES.map(({ d, at }) => (
              <G key={at} transform={at}>
                <Path d={d} stroke={dark.doodle} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </G>
            ))}
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#chat-doodles)" />
      </Svg>
    </View>
  );
}
