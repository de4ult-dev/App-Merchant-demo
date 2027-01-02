import type { TFunction } from "i18next";

import { money } from "../../lib/format";

/** An offer's price in words. A merchant may leave it out and agree on it in the chat. */
export function priceText(t: TFunction, price: number | null | undefined): string {
  return price ? `${money(price)} ${t("common.currency")}` : t("market.noPrice");
}
