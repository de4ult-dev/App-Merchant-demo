import { ReactNode } from "react";
import { KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { dark } from "../../theme/dark";
import { useKeyboardLift } from "./ui";
import { Wallpaper } from "./Wallpaper";

/** A conversation's page: the wallpaper, and a message bar that always sits right on the keyboard. */
export function ThreadPage({ children }: { children: ReactNode }) {
  const lift = useKeyboardLift();
  const insets = useSafeAreaInsets();
  // On iPhone the bar's own home-line padding would show as a strip over the keyboard, so all but 8 points go under it.
  const offset = Platform.OS === "ios" ? -Math.max(insets.bottom - 8, 0) : 0;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: dark.wallpaper, paddingBottom: lift }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={offset}>
      <Wallpaper />
      {children}
    </KeyboardAvoidingView>
  );
}
