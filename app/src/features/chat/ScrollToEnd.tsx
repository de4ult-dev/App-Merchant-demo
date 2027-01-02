import { useCallback, useState } from "react";
import { NativeScrollEvent, NativeSyntheticEvent, Pressable, View } from "react-native";
import { useTranslation } from "react-i18next";

import { useIsRTL } from "../../state/settings";
import { dark } from "../../theme/dark";
import { shadow } from "../../theme";
import { Icon } from "../../ui/Icon";

/** How far up the thread the button appears. */
const AWAY = 320;

/** True once the reader has scrolled up. The list is inverted, so the newest message is offset 0. */
export function useAwayFromEnd() {
  const [away, setAway] = useState(false);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => setAway(e.nativeEvent.contentOffset.y > AWAY), []);
  return { away, onScroll };
}

/** Back to the newest message. Lives in a zero-height row between the list and the composer. */
export function ScrollToEnd({ visible, onPress }: { visible: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const rtl = useIsRTL();
  if (!visible) return null;
  return (
    <View style={{ direction: "ltr", height: 0, zIndex: 1 }}>
      <Pressable
        onPress={onPress}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={t("chat.toLatest")}
        style={{ position: "absolute", bottom: 8, [rtl ? "left" : "right"]: 12, width: 42, height: 42, borderRadius: 21, backgroundColor: dark.sunken, alignItems: "center", justifyContent: "center", ...shadow.pop }}
      >
        <Icon name="chevron-down" size={22} tint={dark.muted} />
      </Pressable>
    </View>
  );
}
