import { useState } from "react";
import { Pressable, PressableProps, StyleProp, ViewStyle } from "react-native";

type Props = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
};

/**
 * A Pressable whose style may depend on being pressed. NativeWind drops a style function on the
 * phone, layout and all, so the function is resolved here and Pressable only gets a plain style.
 */
export function Press({ style, onPressIn, onPressOut, ...rest }: Props) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...rest}
      onPressIn={(e) => { setPressed(true); onPressIn?.(e); }}
      onPressOut={(e) => { setPressed(false); onPressOut?.(e); }}
      style={typeof style === "function" ? style({ pressed }) : style}
    />
  );
}
