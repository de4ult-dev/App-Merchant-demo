import { usePathname, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useRef } from "react";
import { View } from "react-native";

import { useLang } from "../../state/settings";

/** The tabs in the order the bar shows them. */
export const TAB_ORDER = ["/prices", "/market", "/messages", "/news", "/account"] as const;

/**
 * Screens whose own sideways scrolling must keep winning. The market's chips and photo strips
 * scroll horizontally, and taking that away to gain a tab swipe would be a bad trade.
 */
const NO_SWIPE = new Set<string>(["/market"]);

/**
 * Which tab a horizontal drag lands on, or null when the drag is not a swipe.
 *
 * The rule is the reader's, not the code's: in Arabic the bar runs right to left, so a drag to
 * the left moves to the tab that sits to its left, which is the next one in that order. A drag
 * that is more vertical than horizontal is a scroll, and is left alone.
 */
export function tabAfterSwipe(
  order: readonly string[],
  current: string,
  dx: number,
  dy: number,
  lang: "ar" | "en",
  blocked: Set<string> = NO_SWIPE,
): string | null {
  if (blocked.has(current)) return null;
  if (Math.abs(dx) < 60 || Math.abs(dx) <= Math.abs(dy)) return null;
  const here = order.indexOf(current);
  if (here === -1) return null;
  const forward = lang === "ar" ? dx < 0 : dx > 0;
  return order[here + (forward ? 1 : -1)] ?? null;
}

/** The tab screens, swipeable: a horizontal drag moves to the tab next to this one. */
export function TabSwipe({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const lang = useLang();
  const start = useRef<{ x: number; y: number } | null>(null);

  return (
    <View
      style={{ flex: 1 }}
      onTouchStart={(event) => {
        const point = event.nativeEvent.touches[0];
        start.current = point ? { x: point.pageX, y: point.pageY } : null;
      }}
      onTouchEnd={(event) => {
        const from = start.current;
        start.current = null;
        const point = event.nativeEvent.changedTouches[0];
        if (!from || !point) return;
        const target = tabAfterSwipe(TAB_ORDER, pathname, point.pageX - from.x, point.pageY - from.y, lang === "ar" ? "ar" : "en");
        if (target) router.navigate(target as never);
      }}
    >
      {children}
    </View>
  );
}
