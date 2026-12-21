import { CheckCircleFilled, ExclamationCircleFilled, SearchOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import { Card, Flex, Input, Segmented, Space, Table, Typography } from "antd";
import { useMemo, useState } from "react";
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
/** The backend lists at most 100 per call and has no search, so the dashboard loads 100 and searches them here. */
const LIMIT = 100;

export function MerchantsList() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = (FILTERS.includes(params.get("status") as Filter) ? params.get("status") : "under_review") as Filter;
  const [search, setSearch] = useState("");

  const q = useQuery({
    queryKey: ["merchants", "list", status, 1, LIMIT],
    queryFn: () => merchants.list({ status, page: 1, limit: LIMIT }),
  });

  const rows = useMemo(() => {
    const all = q.data?.merchants ?? [];
    const s = search.trim().toLowerCase();
    if (!s) return all;
    const digits = s.replace(/\D/g, "").replace(/^0/, "");
    return all.filter((m) =>
      [m.displayName, m.contactName, m.shopNameEn, m.area, m.governorate, m.commercialRegistryNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(s)) || (digits.length >= 3 && (m.account.mobile ?? "").includes(digits)),
    );
  }, [q.data, search]);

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
          <Segmented<Filter>
            value={status}
            onChange={(v) => setParams(v === "under_review" ? {} : { status: v })}
            options={FILTERS.map((f) => ({ value: f, label: t(`status.${f}`) }))}
          />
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
            pagination={{ pageSize: 20, hideOnSinglePage: true, showTotal: (n) => t("merchants.total", { n }) }}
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
