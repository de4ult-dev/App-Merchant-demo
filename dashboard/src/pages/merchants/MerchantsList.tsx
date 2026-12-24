import { CheckCircleFilled, ExclamationCircleFilled, SearchOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Card, Flex, Grid, Input, Segmented, Select, Space, Table, Typography } from "antd";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router";

import { merchants } from "../../api/endpoints";
import type { Merchant, MerchantStatus } from "../../api/types";
import type { Lang } from "../../i18n";
import { ago, localMobile, when } from "../../lib/format";
import { colors } from "../../theme";
import { ErrorState } from "../../ui/ErrorState";
import { PageHeader } from "../../ui/PageHeader";
import { StatusTag } from "../../ui/StatusTag";

type Filter = MerchantStatus | "all";
const FILTERS: Filter[] = ["under_review", "approved", "rejected", "suspended", "all"];
const PAGE = 20;

export function MerchantsList() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = (FILTERS.includes(params.get("status") as Filter) ? params.get("status") : "under_review") as Filter;
  const screens = Grid.useBreakpoint();
  const narrow = !screens.md;
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);

  // Search on the server (name, area, registry number, mobile), a moment after typing stops.
  useEffect(() => {
    const id = setTimeout(() => {
      setTerm(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [search]);

  const q = useQuery({
    queryKey: ["merchants", "list", status, term, page, PAGE],
    queryFn: () => merchants.list({ status, q: term || undefined, page, limit: PAGE }),
    placeholderData: (prev) => prev,
  });
  const rows = q.data?.merchants ?? [];

  const docCell = (m: Merchant) => {
    const isId = m.identityDocument === "national_id" || (!m.hasShop && m.identityDocument !== "commercial_registry");
    const photo = isId ? m.files.nationalIdPhoto : m.files.registryPhoto;
    return (
      <Space size={6}>
        {photo ? <CheckCircleFilled style={{ color: colors.success }} /> : <ExclamationCircleFilled style={{ color: colors.accent }} />}
        <span>{isId ? t("merchants.nationalId") : t("merchants.registry")}</span>
        {!photo ? <Typography.Text type="secondary">({t("merchants.missingDoc")})</Typography.Text> : null}
      </Space>
    );
  };

  return (
    <>
      <PageHeader title={t("merchants.title")} sub={t("merchants.sub")} />
      <Card styles={{ body: { padding: 0 } }}>
        <Flex gap={12} wrap justify="space-between" align="center" style={{ padding: 16, borderBottom: `1px solid ${colors.border}` }}>
          {/* A segmented control is one wide block that cannot wrap, so on a phone the same choice is a select. */}
          {narrow ? (
            <Select<Filter>
              value={status}
              onChange={(v) => {
                setPage(1);
                setParams(v === "under_review" ? {} : { status: v });
              }}
              options={FILTERS.map((f) => ({ value: f, label: t(`status.${f}`) }))}
              style={{ width: "100%" }}
            />
          ) : (
            <Segmented<Filter>
              value={status}
              onChange={(v) => {
                setPage(1);
                setParams(v === "under_review" ? {} : { status: v });
              }}
              options={FILTERS.map((f) => ({ value: f, label: t(`status.${f}`) }))}
            />
          )}
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t("merchants.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: 320, maxWidth: "100%" }}
          />
        </Flex>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : (
          <Table<Merchant>
            rowKey="id"
            loading={q.isLoading}
            dataSource={rows}
            pagination={{
              current: page,
              pageSize: PAGE,
              total: q.data?.total ?? 0,
              onChange: setPage,
              hideOnSinglePage: true,
              showSizeChanger: false,
              showTotal: (n) => t("merchants.total", { n }),
            }}
            scroll={{ x: 900 }}
            onRow={(m) => ({ onClick: () => nav(`/merchants/${m.id}`), style: { cursor: "pointer" } })}
            columns={[
              {
                title: t("merchants.name"),
                key: "name",
                render: (_, m) => (
                  <div>
                    <div style={{ fontWeight: 600 }}>{m.displayName}</div>
                    <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                      {m.hasShop ? <>{t("merchants.shop")} · <bdi>{m.contactName}</bdi></> : t("merchants.noShop")}
                    </Typography.Text>
                  </div>
                ),
              },
              { title: t("merchants.mobile"), key: "mobile", render: (_, m) => <span dir="ltr" className="num">{localMobile(m.account.mobile)}</span> },
              { title: t("merchants.place"), key: "place", render: (_, m) => <bdi>{[m.area, m.governorate].filter(Boolean).join("، ") || t("common.none")}</bdi> },
              { title: t("merchants.doc"), key: "doc", render: (_, m) => docCell(m) },
              {
                title: t("merchants.joined"),
                key: "joined",
                render: (_, m) => {
                  const at = m.createdAt ?? m.account.createdAt;
                  return <span title={when(at, lang)}>{ago(at, lang)}</span>;
                },
              },
              { title: t("merchants.status"), key: "status", render: (_, m) => <StatusTag status={m.status} /> },
            ]}
          />
        )}
      </Card>
    </>
  );
}
