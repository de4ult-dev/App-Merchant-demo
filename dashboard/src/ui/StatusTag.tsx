import { CheckCircleFilled, ClockCircleFilled, CloseCircleFilled, StopFilled } from "@ant-design/icons";
import { Tag } from "antd";
import { useTranslation } from "react-i18next";

import type { MerchantStatus } from "../api/types";
import { colors } from "../theme";

const LOOK: Record<MerchantStatus, { bg: string; fg: string; icon: React.ReactNode }> = {
  under_review: { bg: colors.accentSoft, fg: colors.onAccent, icon: <ClockCircleFilled /> },
  approved: { bg: colors.successSoft, fg: colors.success, icon: <CheckCircleFilled /> },
  rejected: { bg: colors.dangerSoft, fg: colors.danger, icon: <CloseCircleFilled /> },
  suspended: { bg: colors.sunken, fg: colors.inkMuted, icon: <StopFilled /> },
};

/** Status is always an icon and a word, never colour alone. */
export function StatusTag({ status }: { status: MerchantStatus }) {
  const { t } = useTranslation();
  const l = LOOK[status];
  return (
    <Tag icon={l.icon} style={{ background: l.bg, color: l.fg, borderColor: "transparent", fontWeight: 600, marginInlineEnd: 0 }}>
      {t(`status.${status}`)}
    </Tag>
  );
}
