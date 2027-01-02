import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { useCounters } from "../../api/hooks";
import { ComingSoon } from "../../features/ComingSoon";
import { OffersBrowser } from "../../features/market/OffersBrowser";
import { push } from "../../lib/nav";
import { useAuth } from "../../state/auth";
import { v2 } from "../../theme/v2";
import { Chip, ScreenHeader } from "../../ui/layout";

/** The market: every open offer, with search and filters, and a way to the merchant's own. */
export default function MarketTab() {
  const { t } = useTranslation();
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  const mine = useCounters().data?.rows.postsOpen;
  if (!approved) return <ComingSoon title={t("tabs.market")} icon="store" needsApproval />;
  return (
    <View style={{ flex: 1, backgroundColor: v2.color.page }}>
      <ScreenHeader title={t("tabs.market")} end={<Chip label={t("account.myOffersShort")} count={mine || undefined} on onPress={() => push("/my-offers")} />} />
      <OffersBrowser />
    </View>
  );
}
