import { Button, Result } from "antd";
import { useTranslation } from "react-i18next";

import { ApiError } from "../api/client";

export function errorText(e: unknown, t: (k: string) => string) {
  if (e instanceof ApiError && e.status === 0) return t("common.network");
  return (e as Error)?.message || t("common.error");
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <Result
      status="warning"
      title={t("common.error")}
      subTitle={errorText(error, t)}
      extra={onRetry ? <Button onClick={onRetry}>{t("common.retry")}</Button> : undefined}
    />
  );
}
