import { useQuery } from "@tanstack/react-query";

import { merchants, notifications, phoneModels, prices, saved } from "./endpoints";

/** Today's move per model id, to put the ▲/▼ pill next to every price. */
export function useTodayDeltas() {
  return useQuery({
    queryKey: ["prices", "changes", "all-map"],
    queryFn: () => prices.changes({ direction: "all", limit: 100 }),
    select: (d) => new Map(d.changes.map((c) => [c.phoneModel.id, c])),
  });
}

/** The brand chips: every brand in the catalog. */
export function useBrands() {
  return useQuery({
    queryKey: ["phone-models", "brands"],
    queryFn: () => phoneModels.search({ limit: 100 }),
    select: (d) => [...new Set(d.phoneModels.map((m) => m.brand))].sort(),
    staleTime: 10 * 60_000,
  });
}

export function useUnreadCounts() {
  return useQuery({ queryKey: ["notifications", "counts"], queryFn: notifications.counts, refetchInterval: 60_000 });
}

/** Which offers and stories this merchant saved, to fill the bookmark icons. */
export function useSavedIds() {
  return useQuery({ queryKey: ["saved", "ids"], queryFn: saved.ids, staleTime: 60_000 });
}

/** The numbers on the account screen (10). */
export function useCounters() {
  return useQuery({ queryKey: ["merchant", "counters"], queryFn: merchants.counters });
}
