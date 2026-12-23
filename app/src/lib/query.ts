import { QueryClient } from "@tanstack/react-query";

/**
 * One cache for the whole app.
 *
 * It lives here rather than inside the root layout because a notification tap happens outside any
 * screen - the tap handler has to be able to say "this list is stale now" without being a component.
 */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});
