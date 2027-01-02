import { focusManager, QueryClient } from "@tanstack/react-query";
import { AppState, Platform } from "react-native";

import { wakeSocket } from "../realtime/socket";

/**
 * One cache for the whole app.
 *
 * It lives here rather than inside the root layout because a notification tap happens outside any
 * screen - the tap handler has to be able to say "this list is stale now" without being a component.
 */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

const LONG_AWAY_MS = 30_000;

/** Coming back to the app reconnects and refreshes at once, and nothing polls in the background. */
if (Platform.OS !== "web") {
  let leftAt = 0;
  AppState.addEventListener("change", (state) => {
    if (state === "background") leftAt = Date.now();
    if (state === "active") {
      wakeSocket(leftAt > 0 && Date.now() - leftAt > LONG_AWAY_MS);
      leftAt = 0;
    }
    focusManager.setFocused(state === "active");
  });
}
