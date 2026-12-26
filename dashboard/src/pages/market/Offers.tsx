import { CloseOutlined, SearchOutlined, ShopOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Button, Card, Flex, Grid, Input, Segmented, Select, Table, Tag, Typography } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router";

import { market, merchants } from "../../api/endpoints";
import type { MarketPost } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState } from "../../ui/ErrorState";
import { OfferStatusTag, OfferTypeTag, PricePill, TodayDelta } from "../../ui/market";
import { PageHeader } from "../../ui/PageHeader";

type Status = "open" | "closed" | "all";
type Kind = "all" | "sale" | "wanted";
const STATUSES: Status[] = ["open", "closed", "all"];
const KINDS: Kind[] = ["all", "sale", "wanted"];
const PAGE = 20;

/**
 * Every offer merchants posted in the room, with its seller, its price against today's platform
 * price, and how it ended. ?merchant=<id> narrows it to one merchant (the merchant page links here).
 */
export function Offers() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = (STATUSES.includes(params.get("status") as Status) ? params.get("status") : "open") as Status;
  const kind = (KINDS.includes(params.get("type") as Kind) ? params.get("type") : "all") as Kind;
  const merchantId = params.get("merchant") ?? undefined;
  const narrow = !Grid.useBreakpoint().md;
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setPage(1);
    setParams(next);
  };

  const q = useQuery({
    queryKey: ["offers", status, kind, term, merchantId, page],
    queryFn: () => market.posts({ status, type: kind, q: term, merchant: merchantId, page, limit: PAGE }),
    placeholderData: (prev) => prev,
    refetchInterval: 60_000,
  });
  const who = useQuery({ queryKey: ["merchant", merchantId], queryFn: () => merchants.get(merchantId!), enabled: !!merchantId });

  const statusLabel = (s: Status) => (s === "open" ? t("offers.open") : s === "closed" ? t("offers.closed") : t("offers.all"));
  const kindLabel = (k: Kind) => (k === "sale" ? t("offers.sale") : k === "wanted" ? t("offers.wanted") : t("offers.all"));

  return (
    <>
      <PageHeader title={t("offers.title")} sub={t("offers.sub")} />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={12} wrap justify="space-between" align="center" style={{ padding: 16, borderBottom: `1px solid ${colors.border}` }}>
          <Flex gap={10} wrap align="center">
            {narrow ? (
              <>
                <Select<Status> value={status} onChange={(v) => setParam("status", v === "open" ? null : v)} options={STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))} style={{ minWidth: 130 }} />
                <Select<Kind> value={kind} onChange={(v) => setParam("type", v === "all" ? null : v)} options={KINDS.map((k) => ({ value: k, label: kindLabel(k) }))} style={{ minWidth: 110 }} />
              </>
            ) : (
              <>
                <Segmented<Status> value={status} onChange={(v) => setParam("status", v === "open" ? null : v)} options={STATUSES.map((s) => ({ value: s, label: statusLabel(s) }))} />
                <Segmented<Kind> value={kind} onChange={(v) => setParam("type", v === "all" ? null : v)} options={KINDS.map((k) => ({ value: k, label: kindLabel(k) }))} />
              </>
            )}
            {merchantId ? (
              <Tag
                closable
                closeIcon={<CloseOutlined />}
                onClose={(e) => {
                  e.preventDefault();
                  setParam("merchant", null);
                }}
                icon={<ShopOutlined />}
                style={{ background: colors.primarySoft, color: colors.primary, borderColor: "transparent", fontWeight: 600, padding: "4px 10px", borderRadius: 999 }}
              >
                {t("offers.forMerchant", { name: who.data?.merchant.displayName ?? "…" })}
              </Tag>
            ) : null}
          </Flex>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t("offers.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 320, maxWidth: "100%" }}
          />
        </Flex>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <Table<MarketPost>
            rowKey="id"
            loading={q.isLoading}
            dataSource={q.data?.posts ?? []}
            locale={{ emptyText: t("offers.none") }}
            pagination={{
              current: page,
              pageSize: PAGE,
              total: q.data?.total ?? 0,
              onChange: setPage,
              hideOnSinglePage: true,
              showSizeChanger: false,
              showTotal: (n) => t("offers.total", { n }),
            }}
            scroll={{ x: 980 }}
            columns={[
              {
                title: t("offers.offer"),
                key: "offer",
                render: (_, p) => (
                  <div>
                    <Typography.Text strong dir="ltr" style={{ display: "inline-block" }}>{p.brand} {p.model}</Typography.Text>
                    <div style={{ fontSize: 13, color: colors.inkMuted }}>
                      {[p.storage, p.colour, p.condition === "new" ? t("offers.new") : p.condition === "used" ? t("offers.used") : null, p.area].filter(Boolean).join(" · ")}
                    </div>
                    {p.notes ? <Typography.Text type="secondary" ellipsis style={{ fontSize: 12, maxWidth: 280, display: "block" }}>{p.notes}</Typography.Text> : null}
                  </div>
                ),
              },
              { title: t("offers.type"), key: "type", width: 90, render: (_, p) => <OfferTypeTag type={p.type} /> },
              {
                title: t("offers.price"),
                key: "price",
                width: 170,
                render: (_, p) => (
                  <Flex vertical gap={2} align="flex-start">
                    <PricePill value={p.price} muted={p.status !== "open"} />
                    {p.todayPrice != null ? (
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {t("offers.today")} <span className="num" dir="ltr">{p.todayPrice.toLocaleString("en-US")}</span> <TodayDelta post={p} />
                      </Typography.Text>
                    ) : null}
                  </Flex>
                ),
              },
              { title: t("offers.qty"), key: "qty", width: 70, render: (_, p) => <span className="num">{p.quantity}</span> },
              {
                title: t("offers.seller"),
                key: "seller",
                render: (_, p) =>
                  p.seller?.merchantId ? (
                    <Button type="link" icon={<ShopOutlined />} style={{ padding: 0, height: "auto", fontWeight: 600 }} onClick={() => nav(`/merchants/${p.seller!.merchantId}`)}>
                      {p.seller.displayName ?? "—"}
                    </Button>
                  ) : (
                    <span>{p.seller?.displayName ?? "—"}</span>
                  ),
              },
              { title: t("offers.status"), key: "status", width: 150, render: (_, p) => <OfferStatusTag post={p} /> },
              {
                title: t("offers.posted"),
                key: "posted",
                width: 130,
                render: (_, p) => (
                  <div title={when(p.createdAt, lang)}>
                    <div>{ago(p.createdAt, lang)}</div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>{t("offers.views", { n: p.views })}</Typography.Text>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Card>
    </>
  );
}
