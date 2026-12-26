import { ArrowLeftOutlined, ArrowRightOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Empty, Flex, Spin, Typography } from "antd";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { market } from "../../api/endpoints";
import type { Lang } from "../../i18n";
import { ago } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState } from "../../ui/ErrorState";
import { OfferStatusTag, OfferTypeTag, PricePill } from "../../ui/market";

const LIMIT = 5;

/** A merchant's latest offers, with a link to the full filtered list. */
export function MerchantOffers({ merchantId }: { merchantId: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const Arrow = lang === "ar" ? ArrowLeftOutlined : ArrowRightOutlined;
  const q = useQuery({
    queryKey: ["offers", "merchant", merchantId],
    queryFn: () => market.posts({ status: "all", merchant: merchantId, page: 1, limit: LIMIT }),
  });
  const posts = q.data?.posts ?? [];

  return (
    <Card
      title={<>{t("merchant.offers")} {q.data ? <Typography.Text type="secondary" style={{ fontWeight: 400 }}>({q.data.total})</Typography.Text> : null}</>}
      extra={q.data?.total ? <Button type="link" onClick={() => nav(`/offers?status=all&merchant=${merchantId}`)}>{t("home.seeOffers")} <Arrow /></Button> : null}
    >
      {q.isLoading ? (
        <Flex justify="center" style={{ padding: 24 }}><Spin /></Flex>
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !posts.length ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t("merchant.noOffers")} />
      ) : (
        posts.map((p, i) => (
          <Flex key={p.id} justify="space-between" align="center" gap={10} wrap style={{ padding: "12px 0", borderTop: i ? `1px solid ${colors.border}` : undefined }}>
            <Flex align="center" gap={10} wrap>
              <OfferTypeTag type={p.type} />
              <Typography.Text strong dir="ltr">{p.brand} {p.model}</Typography.Text>
              <Typography.Text type="secondary">{[p.storage, p.quantity > 1 ? `×${p.quantity}` : null].filter(Boolean).join(" ")}</Typography.Text>
              <PricePill value={p.price} muted={p.status !== "open"} />
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>{ago(p.createdAt, lang)}</Typography.Text>
            </Flex>
            <OfferStatusTag post={p} />
          </Flex>
        ))
      )}
    </Card>
  );
}
