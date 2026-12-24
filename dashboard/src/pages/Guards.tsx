import { Button, Result } from "antd";
import { useTranslation } from "react-i18next";
import { Outlet, useNavigate } from "react-router";

import type { Permission } from "../api/types";
import { useAuth } from "../state/auth";

export function RequirePermission({ perm }: { perm: Permission }) {
  const { t } = useTranslation();
  const { can } = useAuth();
  const nav = useNavigate();
  if (can(perm)) return <Outlet />;
  return (
    <Result
      status="403"
      title={t("denied.title")}
      subTitle={t("denied.body", { perm: t(`perms.${perm}`) })}
      extra={<Button onClick={() => nav("/")}>{t("nav.home")}</Button>}
    />
  );
}

export function NotFound() {
  const { t } = useTranslation();
  const nav = useNavigate();
  return <Result status="404" title="404" subTitle={t("notFound")} extra={<Button onClick={() => nav("/")}>{t("nav.home")}</Button>} />;
}
