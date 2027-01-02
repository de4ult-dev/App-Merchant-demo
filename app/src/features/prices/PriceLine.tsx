import { useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from "react-native-svg";

import { useLang } from "../../state/settings";
import { v2 } from "../../theme/v2";

const HEIGHT = 92;
const PAD = 14;

/** The price over the last days as one line, oldest to newest the way the language reads. */
export function PriceLine({ values }: { values: number[] }) {
  const rtl = useLang() === "ar";
  const [width, setWidth] = useState(0);
  const min = Math.min(...values);
  const span = Math.max(...values) - min;
  const points = values.map((v, i) => {
    const along = PAD + (i / (values.length - 1)) * (width - PAD * 2);
    return { x: rtl ? width - along : along, y: span ? PAD + (1 - (v - min) / span) * (HEIGHT - PAD * 2) : HEIGHT / 2 };
  });
  const line = points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <View style={{ height: HEIGHT, direction: "ltr" }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width ? (
        <Svg width={width} height={HEIGHT}>
          <Defs>
            <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={v2.color.accent} stopOpacity={0.28} />
              <Stop offset="1" stopColor={v2.color.accent} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d={`${line} L${last.x} ${HEIGHT} L${points[0].x} ${HEIGHT} Z`} fill="url(#fade)" />
          <Path d={line} stroke={v2.color.accent} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
          <Circle cx={last.x} cy={last.y} r={5} fill={v2.color.accent} stroke={v2.color.card} strokeWidth={2.5} />
        </Svg>
      ) : null}
    </View>
  );
}
