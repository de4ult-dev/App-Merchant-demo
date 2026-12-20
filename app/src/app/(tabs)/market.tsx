import { useTranslation } from "react-i18next";

import { OffersBrowser } from "../../features/market/OffersBrowser";
import { useAuth } from "../../state/auth";
import { ComingSoon } from "../../features/ComingSoon";
import { AppBar, Screen } from "../../ui/kit";

/**
 * Screen 04 · The market. The room moved to the messages list, where conversations live, so the
 * tab is what the market is for browsing: the open offers, with the search box and the filters.
 */
export default function MarketTab() {
  const { t } = useTranslation();
  const approved = useAuth((s) => s.merchant?.merchant.status === "approved");
  if (!approved) return <ComingSoon title={t("tabs.market")} icon="bag" needsApproval />;
  return (
    <Screen>
      <AppBar title={t("tabs.market")} onBack={false} />
      <OffersBrowser />
    </Screen>
  );
}
