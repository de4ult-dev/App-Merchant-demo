import { useTranslation } from "react-i18next";

import { ComingSoon } from "../../features/ComingSoon";

export default function Tab() {
  const { t } = useTranslation();
  return <ComingSoon title={t("tabs.messages")} icon="chat" needsApproval={true} />;
}
