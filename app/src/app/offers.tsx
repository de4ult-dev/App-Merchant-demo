import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { OffersBrowser } from "../features/market/OffersBrowser";
import { AppBar, Screen } from "../ui/kit";

/**
 * Screen 20 · Open offers: the market's posts without the chat, filterable by type and brand.
 * 20b: /offers?q=<model>&label=<brand model>, opened from a phone's page, shows that model only.
 * 20c: /offers?focus=1, opened from the search mark, starts in the search box.
 */
export default function Offers() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ q?: string; label?: string; focus?: string }>();
  return (
    <Screen>
      <AppBar title={params.q ? t("offers.forModel", { m: params.label ?? params.q }) : t("offers.title")} />
      <OffersBrowser initialQuery={params.q} label={params.label} focus={params.focus === "1"} />
    </Screen>
  );
}
